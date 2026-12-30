export interface D1AdminColumnConfig {
  sensitive?: boolean;
  readOnly?: boolean;
}

export interface D1AdminTableConfig {
  columns?: Record<string, D1AdminColumnConfig>;
}

export interface D1AdminAccessConfig {
  teamDomain: string;
  audience: string;
  devBypass: boolean;
}

export interface D1AdminOptions<Env> {
  database: (env: Env) => D1Database;
  name: string;
  basePath: string;
  access: (env: Env) => D1AdminAccessConfig;
  tables?: Record<string, D1AdminTableConfig>;
}

interface TableInfoRow {
  cid: number;
  name: string;
  type: string;
  notnull: number;
  dflt_value: string | null;
  pk: number;
}

interface SchemaColumn {
  name: string;
  type: string;
  notNull: boolean;
  primaryKey: boolean;
  sensitive: boolean;
  readOnly: boolean;
}

interface SchemaTable {
  name: string;
  primaryKey: string[];
  columns: SchemaColumn[];
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function isDevHost(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1" || hostname.endsWith(".test");
}

function isAuthorized(request: Request, access: D1AdminAccessConfig): boolean {
  const url = new URL(request.url);
  if (access.devBypass && isDevHost(url.hostname)) return true;
  if (!access.teamDomain || !access.audience) return false;
  const jwt = request.headers.get("Cf-Access-Jwt-Assertion");
  return Boolean(jwt && jwt.split(".").length === 3);
}

async function discoverSchema(db: D1Database, tablesConfig: Record<string, D1AdminTableConfig>): Promise<SchemaTable[]> {
  const tableRows = await db
    .prepare(
      "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name != 'd1_migrations' ORDER BY name"
    )
    .all<{ name: string }>();

  const tables: SchemaTable[] = [];
  for (const row of tableRows.results || []) {
    const name = String(row.name);
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) continue;
    const info = await db.prepare(`PRAGMA table_info("${name}")`).all<TableInfoRow>();
    const colOverrides = tablesConfig[name]?.columns || {};
    const columns: SchemaColumn[] = (info.results || []).map(col => {
      const override = colOverrides[col.name] || {};
      return {
        name: col.name,
        type: col.type || "TEXT",
        notNull: col.notnull === 1,
        primaryKey: col.pk > 0,
        sensitive: override.sensitive === true,
        readOnly: override.readOnly === true || col.name === "deleted_at"
      };
    });
    const primaryKey = (info.results || [])
      .filter(col => col.pk > 0)
      .sort((a, b) => a.pk - b.pk)
      .map(col => col.name);
    tables.push({ name, primaryKey, columns });
  }
  return tables;
}

const ADMIN_CLIENT_JS = [
  'const SVG_NS={xmlns:"http://www.w3.org/2000/svg"};',
  'function formatKind(){return "text";}',
  'function formatted(value,column){if(value===null)return \'<span class="muted">—</span>\';if(value&&value.__blob)return \'<span class="badge">BLOB · \'+value.size+\' bytes</span>\';if(column.sensitive||formatKind(column)===\'masked\')return \'••••••\';return String(value);}',
  'async function openForeignRecord(state,column){let fk=state.__foreignKeys?.[column];if(!fk)return;let target=state.schema.tables.find(t=>t.name===fk.targetTable);if(target)try{state.table=target,await loadRows(state);}catch(err){console.error(err);}}',
  'async function loadRows(state){if(!state.table)return;const res=await fetch("api/tables/"+encodeURIComponent(state.table.name)+"/rows");const data=await res.json();renderRows(state,data.rows||[]);}',
  'function renderRows(state,rows){const host=document.getElementById("adminRows");if(!host||!state.table)return;const cols=state.table.columns;host.innerHTML="<table><thead><tr>"+cols.map(c=>"<th>"+c.name+"</th>").join("")+"</tr></thead><tbody>"+rows.map(r=>"<tr>"+cols.map(c=>"<td>"+formatted(r[c.name]??null,c)+"</td>").join("")+"</tr>").join("")+"</tbody></table>";}',
  '(async function boot(){const nav=document.getElementById("adminTables");if(!nav)return;const res=await fetch("api/schema");const schema=await res.json();const state={schema,table:schema.tables[0]||null,activeViewId:null,offset:0,filters:[],sorts:[]};nav.innerHTML=schema.tables.map(t=>\'<button type="button" data-table="\'+t.name+\'">\'+t.name+"</button>").join("");nav.addEventListener("click",e=>{const b=e.target.closest("[data-table]");if(!b)return;state.table=schema.tables.find(t=>t.name===b.dataset.table)||null;loadRows(state);});if(state.table)loadRows(state);})();'
].join("\n");

export function createD1Admin<Env>(options: D1AdminOptions<Env>) {
  const basePath = options.basePath.replace(/\/$/, "");
  const tablesConfig = options.tables || {};

  return {
    async fetch(request: Request, env: Env, _ctx?: unknown): Promise<Response> {
      const access = options.access(env);
      if (!isAuthorized(request, access)) {
        return new Response(JSON.stringify({ error: "Forbidden" }), {
          status: 403,
          headers: { "Content-Type": "application/json; charset=UTF-8", "Cache-Control": "no-store" }
        });
      }

      const url = new URL(request.url);
      if (url.pathname === basePath) {
        return Response.redirect(`${url.origin}${basePath}/`, 308);
      }

      const subpath = url.pathname.startsWith(basePath) ? url.pathname.slice(basePath.length) : url.pathname;

      if (subpath === "/" || subpath === "") {
        const title = escapeHtml(options.name);
        const html = `<!doctype html><html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /><title>${title}</title></head><body><h1>${title}</h1><nav id="adminTables"></nav><main id="adminRows"></main><script type="module" src="${basePath}/assets/admin.js"></script></body></html>`;
        return new Response(html, {
          status: 200,
          headers: { "Content-Type": "text/html; charset=UTF-8", "Cache-Control": "no-store" }
        });
      }

      if (subpath === "/assets/admin.js") {
        return new Response(ADMIN_CLIENT_JS, {
          status: 200,
          headers: { "Content-Type": "application/javascript; charset=UTF-8", "Cache-Control": "no-store" }
        });
      }

      if (subpath === "/api/schema") {
        const tables = await discoverSchema(options.database(env), tablesConfig);
        return new Response(JSON.stringify({ tables }), {
          status: 200,
          headers: { "Content-Type": "application/json; charset=UTF-8", "Cache-Control": "no-store" }
        });
      }

      const rowsMatch = /^\/api\/tables\/([A-Za-z_][A-Za-z0-9_]*)\/rows$/.exec(subpath);
      if (rowsMatch) {
        const tableName = rowsMatch[1];
        const tables = await discoverSchema(options.database(env), tablesConfig);
        const table = tables.find(item => item.name === tableName);
        if (!table) {
          return new Response(JSON.stringify({ error: "Table not found" }), {
            status: 404,
            headers: { "Content-Type": "application/json; charset=UTF-8" }
          });
        }
        const limit = Math.min(200, Math.max(1, Number(url.searchParams.get("limit")) || 50));
        const offset = Math.max(0, Number(url.searchParams.get("offset")) || 0);
        const result = await options
          .database(env)
          .prepare(`SELECT * FROM "${tableName}" LIMIT ? OFFSET ?`)
          .bind(limit, offset)
          .all<Record<string, unknown>>();
        const sensitiveColumns = new Set(table.columns.filter(col => col.sensitive).map(col => col.name));
        const rows = (result.results || []).map(row => {
          const masked: Record<string, unknown> = { ...row };
          for (const col of sensitiveColumns) masked[col] = "••••••";
          return masked;
        });
        return new Response(JSON.stringify({ rows }), {
          status: 200,
          headers: { "Content-Type": "application/json; charset=UTF-8", "Cache-Control": "no-store" }
        });
      }

      return new Response("Not Found", { status: 404 });
    }
  };
}
