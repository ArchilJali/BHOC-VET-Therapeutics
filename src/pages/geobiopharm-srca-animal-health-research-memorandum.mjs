import {attrs,esc} from '../lib/html.mjs';

const figure = photo => `<figure style="margin:1.5rem auto;max-width:42rem">
  <img src="${esc(photo.src)}" alt="${esc(photo.alt)}" width="${photo.width}" height="${photo.height}" style="display:block;width:100%;height:auto">
  <figcaption style="margin-top:.6rem;font-size:.95rem;line-height:1.5">${esc(photo.caption)}</figcaption>
</figure>`;

export default page=>`<main id="main" class="subpage-main">
  <article class="page-section" aria-labelledby="geobiopharm-srca-animal-health-research-memorandum-heading">
    <header class="section-heading">
      <span class="page-eyebrow">${esc(page.eyebrow)}</span>
      <h1 id="geobiopharm-srca-animal-health-research-memorandum-heading">${esc(page.heading)}</h1>
      <p>${esc(page.lead)}</p>
      <p><time datetime="${esc(page.datePublished)}">${esc(page.dateLabel)}</time> · Author: Archil Jaliashvili</p>
    </header>
    <div class="section-copy">
      ${figure(page.photos[0])}
      ${page.paragraphs.map(text=>`<p>${esc(text)}</p>`).join('\n      ')}
      <p>Official announcement: <a class="text-link" ${attrs(page.sourceLink)}>Scientific-Research Center of Agriculture (Facebook, Georgian)</a></p>
      ${figure(page.photos[1])}
      <h2>Related links and original photograph</h2>
      <ul>
        ${[page.photoLink,...page.referenceGroups.flatMap(group=>group.links)].map(item=>`<li><a class="text-link" ${attrs(item)}>${esc(item.label)}</a></li>`).join('\n        ')}
      </ul>
      <h2>Related reading</h2>
      <ul>
        ${page.relatedLinks.map(item=>`<li><a class="text-link" ${attrs(item)}>${esc(item.label)}</a></li>`).join('\n        ')}
      </ul>
    </div>
  </article>
</main>`;
