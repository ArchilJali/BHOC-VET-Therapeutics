import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {applyPublicationMetadata} from './publication-metadata.mjs';

const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const out=path.resolve(root,process.argv[2]||'dist');
const site=JSON.parse(await fs.readFile(path.join(root,'content/site.json'),'utf8'));
applyPublicationMetadata(site,root);
const vetRWE='https://bhoctherapeutics.com/evidence/library/veterinary/Vet-index.html';
const vetSearch='https://bhoctherapeutics.com/evidence/library/veterinary/Vet-search.html';
const re=s=>String(s).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const htmlText=s=>String(s).replaceAll('&','&amp;');

const expectedPages=[
  'index.html',
  'product.html',
  'applications.html',
  'science.html',
  'initiative.html',
  'related-information.html',
  'news.html',
  'site-updates.html',
  'site-map.html',
  'feline-blood-transfusion-compatibility.html',
  'contact.html'
];
const expectedSchemaTypes={
  'index.html':'WebPage',
  'product.html':'WebPage',
  'applications.html':'WebPage',
  'science.html':'WebPage',
  'initiative.html':'WebPage',
  'related-information.html':'CollectionPage',
  'news.html':'CollectionPage',
  'site-updates.html':'CollectionPage',
  'site-map.html':'CollectionPage',
  'feline-blood-transfusion-compatibility.html':'Article',
  'contact.html':'ContactPage'
};
const htmlByPage=new Map(await Promise.all(expectedPages.map(async name=>[name,await fs.readFile(path.join(out,name),'utf8')])));
const titles=new Set();
const descriptions=new Set();

for(const [name,html] of htmlByPage){
  assert.ok(!html.includes('https://bhoctherapeutics.com/archil-jaliashvili/'),`${name}: retired author profile referenced`);
  const svgDefinitions=html.match(/<svg class="icon-definitions"[\s\S]*?<\/svg>/)?.[0]||'';
  assert.ok(svgDefinitions,`${name}: shared icon definitions present`);
  assert.ok(!svgDefinitions.includes('\\n'),`${name}: no literal escaped newline in icons`);
  assert.equal((html.match(/<h1\b/g)||[]).length,1,`${name}: exactly one H1`);
  const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(new Set(ids).size,ids.length,`${name}: no duplicate IDs`);

  for(const m of html.matchAll(/<img\b[^>]*>/g)){
    assert.match(m[0],/\balt="/,`${name}: image needs ALT`);
    assert.match(m[0],/\bwidth="\d+"/,`${name}: image needs width`);
    assert.match(m[0],/\bheight="\d+"/,`${name}: image needs height`);
    const alt=m[0].match(/\balt="([^"]*)"/)?.[1]??'';
    assert.ok(alt.length<=220,`${name}: ALT remains concise`);
  }

  const structured=JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  const graph=structured['@graph'];
  const website=graph.find(x=>x['@type']==='WebSite');
  const person=graph.find(x=>x['@type']==='Person');
  const organization=graph.find(x=>x['@type']==='Organization');
  const webPage=graph.find(x=>x['@type']===expectedSchemaTypes[name]);
  assert.equal(website.name,site.name,`${name}: website identity`);
  assert.deepEqual(website.alternateName,site.alternateNames,`${name}: alternate names`);
  assert.equal(person.name,'Archil Jaliashvili',`${name}: author identity`);
  assert.equal(person.jobTitle,'Project Lead, BHOC Veterinary',`${name}: author role`);
  assert.equal(person.url,'https://orcid.org/0009-0006-4712-4942',`${name}: author verified ORCID profile`);
  assert.deepEqual(person.sameAs,['https://www.linkedin.com/in/archil-jaliashvili-bhoc/','https://orcid.org/0009-0006-4712-4942','https://scholar.google.com/citations?user=8jFUmFYAAAAJ'],`${name}: author identity links`);
  assert.equal(organization.email,'info@bhoctherapeutics.com',`${name}: organization contact`);
  assert.equal(organization['@id'],'https://bhoctherapeutics.com/#organization',`${name}: parent organization identity`);
  assert.ok(webPage,`${name}: expected page schema`);
  assert.equal(webPage.author['@id'],'https://bhoctherapeutics.com/#archil-jaliashvili',`${name}: page author`);
  assert.ok(webPage.about.length>=8,`${name}: semantic topic coverage`);

  const canonical=name==='index.html'?'https://bhocvet.com/':`https://bhocvet.com/${name}`;
  assert.ok(html.includes(`rel="canonical" href="${canonical}"`),`${name}: canonical`);
  const title=html.match(/<title>([^<]+)<\/title>/)?.[1];
  const description=html.match(/<meta name="description" content="([^"]+)"/)?.[1];
  assert.ok(title&&description,`${name}: title and description`);
  assert.ok(title.length>=20&&title.length<=70,`${name}: title length`);
  assert.ok(description.length>=90&&description.length<=180,`${name}: description length`);
  assert.ok(!titles.has(title),`${name}: unique title`); titles.add(title);
  assert.ok(!descriptions.has(description),`${name}: unique description`); descriptions.add(description);
  assert.match(html,/<meta name="author" content="Archil Jaliashvili">/,`${name}: author metadata`);
  const socialImage=name==='feline-blood-transfusion-compatibility.html'?'assets/news/everycat-oxyglobin-use-in-cats.webp':site.socialImage.src;
  assert.match(html,new RegExp(`property="og:image" content="${re('https://bhocvet.com/'+socialImage)}"`),`${name}: social image`);
  assert.match(html,/name="twitter:card" content="summary_large_image"/,`${name}: social card`);
  assert.doesNotMatch(html,/<meta name="keywords"/,`${name}: no obsolete keyword meta`);
  assert.doesNotMatch(html,/https?:\/\/localhost|http:\/\/[^"<\s]*(?:\.css|\.js|\.webp)/,`${name}: no development URLs`);
  assert.doesNotMatch(html,/href="(?:\.\.\/)?evidence\.html(?:[#?"][^>]*)?"/i,`${name}: no links to retired local Evidence page`);
  assert.doesNotMatch(html,/https:\/\/bhocvet\.com\/evidence\.html/i,`${name}: no absolute retired Evidence URL`);
  assert.doesNotMatch(html,/hbo2therapeutics\.com\/our-product/i,`${name}: forbidden corporate link absent`);

  const network=html.match(/<nav class="site-network-bar"[\s\S]*?<\/nav>/)?.[0]||'';
  assert.equal((network.match(/class="network-link network-link-enabled"/g)||[]).length,3,`${name}: three active network links`);
  assert.equal((network.match(/class="network-link network-link-disabled"/g)||[]).length,0,`${name}: no inactive sister-site label`);
  assert.match(network,new RegExp(`href="${re(vetRWE)}"[^>]*>[\\s\\S]*Evidence &amp; Cases ↗`),`${name}: Vet RWE is primary network evidence route`);
  assert.match(network,/href="https:\/\/bhoctherapeutics\.com\/"[^>]*>[\s\S]*BHOC Therapeutics ↗/,`${name}: corporate link`);
  assert.match(network,/href="https:\/\/bhoctransplant\.com\/"[^>]*>[\s\S]*BHOC Transplant ↗/,`${name}: transplant site linked`);

  const footer=html.match(/<footer class="site-footer">[\s\S]*?<\/footer>/)?.[0]||'';
  assert.ok(footer.includes('Project lead: <strong>Archil Jaliashvili</strong>.'),`${name}: footer project lead`);
  assert.equal((footer.match(/class="footer-column"/g)||[]).length,5,`${name}: five footer groups`);
  for(const heading of ['Product','Application','Evidence &amp; Case Studies','Initiative','Information'])assert.ok(footer.includes(`<h2>${heading}</h2>`),`${name}: footer group ${heading}`);
  assert.match(footer,new RegExp(`href="${re(vetRWE)}"[^>]*>[\\s\\S]*Evidence &amp; Case Studies`),`${name}: footer primary RWE route`);
  assert.match(footer,new RegExp(`href="${re(vetSearch)}"[^>]*>Search veterinary publications`),`${name}: footer publication-search route`);
  assert.match(footer,/href="https:\/\/www\.linkedin\.com\/company\/bhoc-therapeutics\/"/,`${name}: footer LinkedIn route`);
  const footerHrefs=[...footer.matchAll(/href="([^"]+)"/g)].map(match=>match[1]);
  assert.equal(new Set(footerHrefs).size,footerHrefs.length,`${name}: footer destinations are unique`);
  const published=site.publication;
  const displayDate=iso=>{const [year,month,day]=iso.split('-');return `${day} ${['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][Number(month)-1]} ${year}`;};
  assert.match(footer,new RegExp(`First published <time datetime="${re(published.firstPublished)}">${re(displayDate(published.firstPublished))}<\\/time>.*${published.updates} updates.*Last updated <time datetime="${re(published.lastUpdated)}">${re(displayDate(published.lastUpdated))}<\\/time>.*Version ${re(published.version)}`),`${name}: publication history`);
}

const home=htmlByPage.get('index.html');
const sharedStyles=await fs.readdir(path.join(out,'assets/css'));
assert.deepEqual(sharedStyles,['site.css'],'Shared pages use one stylesheet');
const searchEntries=JSON.parse(await fs.readFile(path.join(out,'search-data.json'),'utf8'));
assert.ok(searchEntries.some(entry=>entry.href==='initiative/hachiko.html'||entry.href==='./initiative/hachiko.html'),'Search retains the Initiative story');
assert.ok(searchEntries.some(entry=>entry.href==='news.html'),'Search retains the News page');
for(const [name,html] of htmlByPage){
  assert.equal((html.match(/<link rel="stylesheet"/g)||[]).length,1,`${name}: one shared stylesheet`);
  assert.match(html,/data-search-src="\.\/search-data\.json\?v=[a-f0-9]{10}"/,`${name}: search data loads when needed`);
}
const primaryNav=home.match(/<nav id="primary-nav"[\s\S]*?<\/nav>/)?.[0]||'';
assert.match(primaryNav,/class="nav-initiative-entry" href="\.\/initiative\/"/,'Initiative remains first navigation entry');
for(const [href,label] of [
  ['product.html','Product'],
  ['applications.html','Application'],
  [vetRWE,'Evidence & Cases ↗'],
  ['science.html','Science'],
  ['related-information.html','Related Information'],
  ['news.html','News']
])assert.match(primaryNav,new RegExp(`href="${re(href)}"[^>]*>${htmlText(label)}<\\/a>`),`Primary navigation keeps ${label}`);
assert.match(home,new RegExp(`href="${re(vetRWE)}"[^>]*>Evidence &amp; (?:Cases|Case Studies)`),'Homepage biodiversity CTA opens Vet RWE & Cases');
assert.match(home,/<h1 id="veterinary-teams-heading"><span class="audience-heading-line">Precision Oxygen<\/span><span class="audience-heading-line">Therapeutics\.<\/span><\/h1>/,'Homepage H1 is visible in the opening section');
assert.doesNotMatch(home,/data-hero-slide|bhoc-initiative-land\.webp/,'Hidden legacy hero is not rendered or preloaded');
assert.match(home,/rel="preload" as="image" href="\.\/assets\/veterinary-team-approved\.webp"/,'Opening veterinary illustration is preloaded');
assert.match(home,/We be of one blood, ye and I\./,'Kipling quotation preserved');

const product=htmlByPage.get('product.html');
assert.match(product,/Product objectives are not regulatory approval\./,'Product boundary preserved');
assert.ok(product.includes(`href="${vetRWE}"`),'Product routes to Vet RWE & Cases URL');
assert.match(product,/Open Evidence &amp; Case Studies/,'Product keeps the Vet RWE & Cases label');

const news=htmlByPage.get('news.html');
const felineArticle=htmlByPage.get('feline-blood-transfusion-compatibility.html');
const felineTeaser=news.match(/<article class="[^"]*" id="cats-blood-compatibility-oxyglobin">[\s\S]*?<\/article>/)?.[0]||'';
assert.match(felineTeaser,/href="feline-blood-transfusion-compatibility\.html"/,'Feline news teaser opens the permanent article');
assert.doesNotMatch(felineTeaser,/29,201|story-references/,'The full article and reference list live outside the news feed');
for(const source of ['1098612X211007071','jvim.17215','18455461','14664199','12420832'])assert.ok(felineArticle.includes(source),'Feline article preserves its scientific source: '+source);
assert.match(felineArticle,/does not establish safety or efficacy for BHOC/,'Historical findings remain product-specific');
assert.ok(searchEntries.some(entry=>entry.href==='feline-blood-transfusion-compatibility.html'),'Search includes the permanent feline article');
assert.match(news,/Vet Real-World Evidence &amp; Cases/,'News identifies the canonical veterinary RWE library');
assert.match(news,new RegExp(`href="${re(vetRWE)}"`),'News routes directly to Vet RWE & Cases');
assert.doesNotMatch(news,/evidence directory/i,'News no longer describes a duplicate evidence directory');
assert.match(news,/id="wodan-penn-vet-oxyglobin-k19"/,'News preserves Wodan Evidence K19 story');
assert.match(news,/assets\/news\/wodan-bellwether-no-49-page-23\.webp/,'Wodan story uses the local documentary source image');
assert.match(news,/Vet-case-K19-Wodan-Oxyglobin\.html/,'Wodan story routes to Evidence K19');
assert.match(news,/repository\.upenn\.edu\/bitstreams\/77cb33be-84e9-4823-8648-5e76e24ff719\/download/,'Wodan story preserves the original Bellwether source');
assert.match(news,/BHOC reviews its Initiative in relation to the Kunming-Montreal Global Biodiversity Framework\./,'News contains the dated global biodiversity position');
const frameworkStory=news.match(/<article class="[^"]*" id="bhoc-kunming-montreal-global-biodiversity-framework-2026">[\s\S]*?<\/article>/)?.[0]||'';
assert.ok(frameworkStory,'News renders the global biodiversity position as a distinct story');
assert.match(frameworkStory,/src="assets\/news\/kunming-montreal-global-biodiversity-framework\.png"/,'Framework story uses the supplied GBF visual identity instead of the BHOC Initiative mark');
assert.match(frameworkStory,/alt="Kunming-Montreal Global Biodiversity Framework visual identity, shown for informational context only"/,'Framework visual has precise non-affiliation ALT text');
assert.doesNotMatch(frameworkStory,/assets\/reference-initiative-mark\.webp/,'Framework story does not display the BHOC Initiative mark');
const frameworkNewsLink=news.match(/<a class="story-link" href="\.\/initiative\/#global-biodiversity-framework"[^>]*>/)?.[0]||'';
assert.ok(frameworkNewsLink,'News routes to the existing Initiative framework section');
assert.doesNotMatch(frameworkNewsLink,/target="_blank"/,'Internal Initiative position link stays in the same tab');

assert.match(htmlByPage.get('science.html'),new RegExp(re(vetRWE)),'Science routes to Vet RWE');
assert.match(htmlByPage.get('applications.html'),/Vet-search\.html/,'Applications routes into veterinary source search');
assert.match(htmlByPage.get('related-information.html'),/>Professional publications</,'Related Information preserved');
assert.match(htmlByPage.get('contact.html'),/data-contact-email="info@bhoctherapeutics\.com"/,'Contact preserved');

const initiativeHomePath=path.join(out,'initiative','index.html');
const initiativeHome=await fs.readFile(initiativeHomePath,'utf8');
assert.equal((initiativeHome.match(/<h1\b/g)||[]).length,1,'initiative/index.html: exactly one H1');
const initiativeStructured=JSON.parse(initiativeHome.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
const initiativePage=initiativeStructured['@graph'].find(item=>item['@type']==='WebPage');
assert.equal(initiativePage.author.url,'https://orcid.org/0009-0006-4712-4942','Initiative author verified ORCID profile');
assert.deepEqual(initiativePage.author.sameAs,['https://www.linkedin.com/in/archil-jaliashvili-bhoc/','https://orcid.org/0009-0006-4712-4942','https://scholar.google.com/citations?user=8jFUmFYAAAAJ'],'Initiative author identity links');
const initiativeBlockNames=[...initiativeHome.matchAll(/<!-- BLOCK ([a-z-]+): content\/initiative\/blocks\/[a-z-]+\.json -->/g)].map(match=>match[1]);
assert.deepEqual(initiativeBlockNames,['hero','stats','mission-panel','focus','stories','science-bridge'],'Initiative modular block order');
assert.match(initiativeHome,/rel="canonical" href="https:\/\/bhocvet\.com\/initiative\/"/,'Initiative canonical');
assert.match(initiativeHome,/href="stories\.html">Stories<\/a>/,'Initiative top navigation opens the Stories index');
assert.match(initiativeHome,/href="stories\.html">View all stories<\/a>/,'Initiative keeps its compact cards and a full Stories index link');
assert.match(initiativeHome,/class="story-card"/,'Initiative has compact Stories That Matter card');
assert.match(initiativeHome,/Hachikō: Loyalty, Dignity and Respect/,'Initiative shows Hachiko story');
assert.match(initiativeHome,/class="story-card-phrase">An example of understanding and respect between species — without words, through actions\.<\/p>/,'Hachiko card keeps its own story phrase');
assert.equal((initiativeHome.match(/class="hero-photo hero-photo-/g)||[]).length,6,'Initiative hero keeps six photographs');
assert.equal((initiativeHome.match(/class="focus-card"/g)||[]).length,7,'Initiative keeps seven focus cards');
assert.match(initiativeHome,new RegExp(`href="${re(vetRWE)}"[\\s\\S]*(?:Evidence &amp; Case Studies|Evidence &amp; Cases)`),'Initiative links to Vet RWE & Cases');
assert.match(initiativeHome,new RegExp(`href="${re(vetSearch)}"[\\s\\S]*Search veterinary publications`),'Initiative has distinct publication search route');
assert.match(initiativeHome,/id="global-biodiversity-framework"/,'Initiative contains the anchored global biodiversity framework statement');
assert.match(initiativeHome,/Kunming-Montreal Global Biodiversity Framework/,'Initiative names the global framework in visible copy');
assert.match(initiativeHome,/This does not imply a formal partnership or endorsement by the Convention on Biological Diversity\./,'Initiative preserves the non-affiliation boundary');
assert.match(initiativeHome,/href="https:\/\/www\.cbd\.int\/gbf\/goals"/,'Initiative links to the official framework goals');
assert.doesNotMatch(initiativeHome,/href="\.\.\/evidence\.html"/,'Initiative no longer links to retired Evidence page');
assert.doesNotMatch(initiativeHome,/https:\/\/bhocvet\.com\/evidence\.html/,'Initiative has no absolute retired Evidence URL');
assert.doesNotMatch(initiativeHome,/hbo2therapeutics\.com\/our-product/i,'Initiative forbidden corporate link absent');

const initiativeRights=await fs.readFile(path.join(out,'initiative','image-rights.html'),'utf8');
assert.match(initiativeRights,/<meta name="robots" content="noindex,follow">/,'Image-rights register remains noindex');
const hachikoStory=await fs.readFile(path.join(out,'initiative','hachiko.html'),'utf8');
assert.equal((hachikoStory.match(/<h1\b/g)||[]).length,1,'Hachiko story has exactly one H1');
assert.match(hachikoStory,/Hachikō: Loyalty, Dignity and Respect/,'Hachiko story title');
assert.match(hachikoStory,/Hachiko_on_watch\.webp/,'Hachiko story includes waiting photo');
assert.match(hachikoStory,/Death_of_Hachiko_-_Last_Photo\.jpg/,'Hachiko story includes final historical photo');
assert.match(hachikoStory,/rel="canonical" href="https:\/\/bhocvet\.com\/initiative\/hachiko\.html"/,'Hachiko story canonical');
const storiesIndex=await fs.readFile(path.join(out,'initiative','stories.html'),'utf8');
assert.equal((storiesIndex.match(/<h1\b/g)||[]).length,1,'Stories index has one H1');
assert.match(storiesIndex,/rel="canonical" href="https:\/\/bhocvet\.com\/initiative\/stories\.html"/,'Stories index canonical');
const storiesGraph=JSON.parse(storiesIndex.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'];
const collection=storiesGraph.find(item=>item['@type']==='CollectionPage');
assert.ok(collection,'Stories index uses CollectionPage schema');
const storyFiles=(await fs.readdir(path.join(root,'content/initiative/stories'))).filter(name=>name.endsWith('.json'));
for(const storyFile of storyFiles){
  const story=JSON.parse(await fs.readFile(path.join(root,'content/initiative/stories',storyFile),'utf8'));
  const storyHtml=await fs.readFile(path.join(out,'initiative',story.slug+'.html'),'utf8');
  assert.ok(collection.mainEntity.itemListElement.some(item=>item.url===story.canonical),`${story.slug}: appears in Stories index schema`);
  assert.ok(storiesIndex.includes(`href="${story.slug}.html"`),`${story.slug}: visible index link`);
  assert.match(storyHtml,/aria-label="Breadcrumb"/,'Story has visible breadcrumb navigation');
  assert.match(storyHtml,/href="stories\.html">Stories<\/a>/,'Story breadcrumb links to the Stories index');
  const schema=[...storyHtml.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(match=>JSON.parse(match[1])).find(item=>item['@type']==='BreadcrumbList');
  assert.equal(schema.itemListElement[0].name,'BHOC Veterinary','Story breadcrumb names the correct site');
  assert.equal(schema.itemListElement[2].item,collection.url,'Story breadcrumb schema matches its visible Stories parent');
  assert.equal(schema.itemListElement.at(-1).item,story.canonical,'Story breadcrumb ends at the current article');
}
assert.doesNotMatch(initiativeRights,/href="\.\.\/evidence\.html"/,'Image-rights page has no retired Evidence link');

for(const redirectName of ['evidence.html','publications.html']){
  const redirect=await fs.readFile(path.join(out,redirectName),'utf8');
  assert.match(redirect,/<meta name="robots" content="noindex,follow">/,`${redirectName}: noindex migration redirect`);
  assert.ok(redirect.includes(`content="0;url=${vetRWE}"`),`${redirectName}: direct migration redirect`);
  assert.ok(redirect.includes(`rel="canonical" href="${vetRWE}"`),`${redirectName}: canonical points to Vet RWE`);
  assert.ok(redirect.includes(`href="${vetRWE}"`),`${redirectName}: accessible fallback link`);
  assert.doesNotMatch(redirect,/bhocvet\.com\/evidence\.html/,`${redirectName}: no self-canonical old Evidence URL`);
}

const sitemap=await fs.readFile(path.join(out,'sitemap.xml'),'utf8');
const sitemapParse=spawnSync('python3',['-c','import sys, xml.etree.ElementTree as ET; ET.parse(sys.argv[1])',path.join(out,'sitemap.xml')],{encoding:'utf8'});
assert.equal(sitemapParse.status,0,`Sitemap is well-formed XML: ${sitemapParse.stderr.trim()}`);
for(const page of ['product.html','applications.html','science.html','initiative.html','related-information.html','news.html','contact.html'])assert.match(sitemap,new RegExp(`https:\/\/bhocvet\\.com\/${page.replace('.','\\.')}`),`Sitemap includes ${page}`);
assert.match(sitemap,/https:\/\/bhocvet\.com\/initiative\//,'Sitemap includes full Initiative');
assert.match(sitemap,/https:\/\/bhocvet\.com\/feline-blood-transfusion-compatibility\.html/,'Sitemap includes the permanent feline article');
assert.match(sitemap,/https:\/\/bhocvet\.com\/initiative\/hachiko\.html/,'Sitemap includes Hachiko story');
assert.match(sitemap,/https:\/\/bhocvet\.com\/initiative\/stories\.html/,'Sitemap includes Stories index');
assert.doesNotMatch(sitemap,/https:\/\/bhocvet\.com\/evidence\.html/,'Sitemap excludes retired Evidence page');
assert.doesNotMatch(sitemap,/publications\.html/,'Sitemap excludes legacy publications redirect');

const robots=await fs.readFile(path.join(out,'robots.txt'),'utf8');
assert.match(robots,/Sitemap: https:\/\/bhocvet\.com\/sitemap\.xml/,'robots points to sitemap');
const cname=(await fs.readFile(path.join(out,'CNAME'),'utf8')).trim();
assert.equal(cname,'bhocvet.com','CNAME preserved');
const notFound=await fs.readFile(path.join(out,'404.html'),'utf8');
assert.match(notFound,/<meta name="robots" content="noindex">/,'404 stays noindex');

const generatedHtml=[];
async function collectHtml(directory){
  for(const entry of await fs.readdir(directory,{withFileTypes:true})){
    const absolute=path.join(directory,entry.name);
    if(entry.isDirectory())await collectHtml(absolute);
    else if(entry.isFile()&&/\.html?$/i.test(entry.name))generatedHtml.push(absolute);
  }
}
await collectHtml(out);
for(const absolute of generatedHtml){
  const relative=path.relative(out,absolute);
  const html=await fs.readFile(absolute,'utf8');
  const directives=[...html.matchAll(/<meta\b(?=[^>]*\bname=["']yandex["'])(?=[^>]*\bcontent=["']noindex["'])[^>]*>/gi)];
  assert.equal(directives.length,1,`${relative}: exactly one Yandex-only noindex directive required`);
  for(const block of html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)){
    const structured=JSON.parse(block[1]);
    const nodes=structured['@graph']||[structured];
    for(const article of nodes.filter(node=>node['@type']==='Article')){
      assert.ok(!Object.hasOwn(article,'breadcrumb'),`${relative}: breadcrumb belongs on WebPage, not Article`);
      if(!nodes.some(node=>node['@type']==='WebSite'&&node['@id']==='https://bhocvet.com/#website'))continue;
      const page=nodes.find(node=>node['@id']===article.mainEntityOfPage?.['@id']);
      assert.equal(page?.['@type'],'WebPage',`${relative}: article references its WebPage`);
      assert.equal(page.mainEntity?.['@id'],article['@id'],`${relative}: WebPage references its article`);
      assert.ok(nodes.some(node=>node['@type']==='BreadcrumbList'&&node['@id']===page.breadcrumb?.['@id']),`${relative}: WebPage references its breadcrumb`);
    }
  }
}

const directoryHtml=await fs.readFile(path.join(out,'site-map.html'),'utf8');
const directoryMain=directoryHtml.match(/<main\b[\s\S]*?<\/main>/)?.[0]||'';
const listedUrls=new Set([...sitemap.matchAll(/<loc>(https:\/\/bhocvet\.com\/[^<]*)<\/loc>/g)].map(m=>m[1]));
listedUrls.delete('https://bhocvet.com/site-map.html');
const directoryUrls=new Set([...directoryMain.matchAll(/href="([^"]+)"/g)].map(m=>new URL(m[1],'https://bhocvet.com/site-map.html').href));
for(const url of listedUrls)assert.ok(directoryUrls.has(url),'Site map lists '+url);
assert.ok(searchEntries.some(e=>e.href==='site-map.html'),'Search includes the visual directory');
console.log(`Passed: ${expectedPages.length} indexed BHOC Veterinary pages, Initiative, migration redirects, ${generatedHtml.length} Yandex-blocked HTML files, schema, links, sitemap and retired-Evidence cleanup.`);
