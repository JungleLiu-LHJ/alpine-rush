// Package the same entry point with embedded fonts, code and art for file:// play.
import {build} from 'vite'
import {readFile,writeFile} from 'node:fs/promises'

const notices=await Promise.all(['three','fflate','@fontsource/barlow-condensed','@fontsource/racing-sans-one'].map(async name=>
  name+'\n'+await readFile('node_modules/'+name+'/LICENSE','utf8')))
await writeFile('dist/THIRD_PARTY.txt',notices.join('\n\n'))
const {output}=await build({configFile:false,base:'./',logLevel:'warn',build:{
  write:false,assetsInlineLimit:1024*1024,rollupOptions:{output:{inlineDynamicImports:true}},
  chunkSizeWarningLimit:600,
}})
const script=output.find(file=>file.type==='chunk').code
const css=output.find(file=>file.fileName.endsWith('.css')).source
let html=output.find(file=>file.fileName==='index.html').source
const data=async (name,type)=>'data:'+type+';base64,'+(await readFile('public/'+name)).toString('base64')
const [alps,fir,mark]=await Promise.all([data('art/alps.webp','image/webp'),data('art/fir.webp','image/webp'),data('mark.svg','image/svg+xml')])
html=html.replace(/<script type="module"[^>]*><\/script>/,'')
  .replace(/<link rel="stylesheet"[^>]*>/,()=>'<style>'+css+'</style>')
  .replace('./mark.svg',()=>mark)
  .replace('</body>',()=>'<script id="mountains" type="application/json">'+JSON.stringify([alps,fir])+
    '</script><script type="module">'+script.replace(/<\/script/gi,'<\\/script')+'</script></body>')+
  '\n<!--\n'+notices.join('\n\n')+'\n-->'
await writeFile('Alpine-Rush.html',html)
