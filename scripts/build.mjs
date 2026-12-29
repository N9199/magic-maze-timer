// Dependency-free build. Source stays readable; Pages serves a single HTML
// with inline styles and scripts, plus immutable media and the offline worker.
import { readFileSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import vm from "node:vm";
const read = path => readFileSync("site/" + path);
const str = path => read(path).toString();
const hash = bytes => createHash("sha256").update(bytes).digest("hex").slice(0, 12);
const sources = ["index.html","style.css","visual.css","timer.mjs","timer-display.mjs","alarm.mjs","visual-css.mjs","visual.mjs","app.mjs","sw.js","manifest.webmanifest","alarm.mp3","icon-192.png","icon-512.png","benchmark.html","benchmark.mjs"];
const version = hash(Buffer.concat([readFileSync("scripts/build.mjs"), ...sources.map(read)]));
rmSync("dist", {recursive:true, force:true});
mkdirSync("dist/assets", {recursive:true});
const write = (path, value) => writeFileSync("dist/" + path, value);
const assetPaths = {};
for (const name of ["alarm.mp3","icon-192.png","icon-512.png"]) {
  const bytes = read(name), path = "assets/" + name.replace(/\.(\w+)$/, "-" + hash(bytes) + ".$1");
  write(path, bytes); assetPaths[name] = "./" + path;
}
const manifest = JSON.parse(str("manifest.webmanifest"));
for (const icon of manifest.icons) icon.src = assetPaths[icon.src.slice(2)];
write("manifest.webmanifest", JSON.stringify(manifest));
const worker = "./sw-" + version + ".js";
const assets = ["./manifest.webmanifest", ...Object.values(assetPaths)];
const bundle = files => {
  // ES modules only use one-line imports and named exports in this project.
  const source=files.map(str).join("\n")
    .replace(/^import .*;\s*$/gm, "")
    .replace(/^export (?=(?:async )?(?:const|function|let) )/gm, "")
    .replace(/^\s*\/\/[^\n]*$/gm, "")
    .split("\n").map(line => line.trim()).filter(Boolean).join("\n");
  new vm.Script(source); // Fail the build if compaction produced invalid JS.
  if (/<\/script/i.test(source)) throw Error("Unexpected closing script tag");
  return source;
};
const css = ["style.css","visual.css"].map(str).join("\n").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g," ").trim().replace(/\s*([{};])\s*/g,"$1");
function inline(html, files, entry) {
  return html.replace(/<link rel="stylesheet" href="\.\/style\.css(?:\?v=\d+)?">\s*<link rel="stylesheet" href="\.\/visual\.css">/, "<style>"+css+"</style>")
    .replace('<script type="module" src="./'+entry+'"></script>', () => '<script type="module">'+bundle(files)+'</script>')
    .replace(/>\s+</g, "><").trim();
}
let app = inline(str("index.html"), ["timer.mjs","alarm.mjs","visual-css.mjs","app.mjs"], "app.mjs")
  .replace('<html lang="en">', '<html lang="en" data-build="'+version+'" data-worker="'+worker+'">');
for (const [name,path] of Object.entries(assetPaths)) app=app.replaceAll("./"+name,path);
if (/drainEasing|nextDisplayDelay|formatFlip|supportsCSSClock/.test(app))
  throw Error("Benchmark-only renderer leaked into the production bundle");
write("index.html", app);
// Search Console verification is served verbatim, outside the offline cache.
write("google3ba37ec31d50dd66.html", read("google3ba37ec31d50dd66.html"));
write("benchmark.html", inline(str("benchmark.html"), ["timer.mjs","timer-display.mjs","visual-css.mjs","visual.mjs","benchmark.mjs"], "benchmark.mjs"));
write(worker.slice(2), str("sw.js").replace('"__BUILD__"',JSON.stringify(version)).replace("/*__ASSETS__*/[]",JSON.stringify(assets)));
const files = ["index.html",worker.slice(2),"manifest.webmanifest",...Object.values(assetPaths).map(x=>x.slice(2))];
const sizes = files.map(file => {
  const bytes=readFileSync("dist/"+file);
  return {file,raw:bytes.length,transfer:/\.(mp3|png)$/.test(file)?bytes.length:gzipSync(bytes,{level:9}).length};
});
console.table(sizes);
console.log("Production total (raw / estimated gzip + media):", sizes.reduce((a,x)=>a+x.raw,0), "/", sizes.reduce((a,x)=>a+x.transfer,0), "bytes");
