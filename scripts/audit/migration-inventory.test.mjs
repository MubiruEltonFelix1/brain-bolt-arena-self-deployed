import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { createMarkers } from "../migration-markers.mjs";

const files = readdirSync(new URL("../../supabase/migrations/", import.meta.url))
  .filter(file=>file.endsWith(".sql")).sort();
const markers = createMarkers({q:()=>"",yes:()=>false});

test("every migration has a unique timestamp and exactly one schema check",()=>{
  for(const file of files) assert.match(file,/^\d{14}_.+\.sql$/);
  assert.equal(new Set(files.map(file=>file.slice(0,14))).size,files.length);
  assert.deepEqual(markers.map(m=>m.file).sort(),files);
});
test("transport changes are never replayed automatically",()=>{
  const transport=markers.filter(m=>/broadcast_transport|transitional_fallback|client_broadcast_optimization/.test(m.file));
  assert.equal(transport.length,3);
  for(const m of transport) assert.equal(m.guard(),false);
});
