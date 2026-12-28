import {esc} from '../lib/html.mjs';
export default (page,sections)=>`<main id="main" class="subpage-main topic-shell site-map-page">
<h1>${esc(page.heading)}</h1>
<div class="inline-actions"><button class="button" type="button" data-open="search-dialog">Search this website</button><a class="text-link" href="https://bhoctherapeutics.com/evidence/library/veterinary/Vet-search.html">Search veterinary publications</a></div>
${sections.map(section=>`<section class="site-map-group"><h2>${esc(section.title)}</h2><ul>${section.items.map(item=>`<li><a href="${esc(item.href)}">${esc(item.title)}</a><p>${esc(item.description||'')}</p></li>`).join('')}</ul></section>`).join('')}
</main>`;
