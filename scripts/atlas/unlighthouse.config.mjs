// Run only in an isolated operator directory with a reviewed list of public paths.
import {readFileSync} from 'node:fs';
const {site,approved,audit}=JSON.parse(readFileSync(process.env.ATLAS_PLAN,'utf8'));
const urls=JSON.parse(process.env.ATLAS_PATHS);
if(!approved||new URL(site).origin!==site||!site.startsWith('https://')||audit.site!==site||
 !Array.isArray(urls)||!urls.length||urls.length>10||!urls.every(path=>/^\/(?!\/)/.test(path)&&
 new URL(path,site).href===site+path&&!/[?#]/.test(path)&&audit.pages.some(x=>x.path===path)))
 throw Error('Revise a lista de páginas públicas');
export default {
 site,urls,
 scanner:{device:'mobile',samples:1,throttle:true,crawler:false,sitemap:false,dynamicSampling:false},
 puppeteerClusterOptions:{maxConcurrency:1},
 lighthouseOptions:{blockedUrlPatterns:['*googletagmanager.com/*','*google-analytics.com/*','*facebook.net/*','*analytics.google.com/*']},
 ci:{reporter:'jsonExpanded'}
}
