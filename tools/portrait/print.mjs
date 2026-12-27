// Run the same canvas print artwork as the game in an empty local page.
import { readFileSync,writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
const {chromium}=await import(process.argv[2]?pathToFileURL(process.argv[2]):'playwright')
const code=readFileSync('src/hooded.js','utf8').split('function print() {')[1].split('const t=new CanvasTexture')[0]
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
  const page=await browser.newPage()
  const uri=await page.evaluate('(() => {'+code+'return canvas.toDataURL()})()')
  writeFileSync('.work/portrait/print.png',Buffer.from(uri.split(',')[1],'base64'))
}finally{await browser.close()}
