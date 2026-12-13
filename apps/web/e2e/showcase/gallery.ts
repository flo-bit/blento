import { catalog } from './catalog.ts';

// A self-contained, file://-friendly contact sheet. No app JS, fonts or remote resources.
export function gallery() {
	const sizes = [1360, 390, 320];
	const panels = Object.entries(catalog).map(([id, [name, kind, note]], i) => {
		const images = sizes
			.map(
				(width) =>
					`<a href="${id}-${width}.png" target="_blank" rel="noopener" aria-label="${name}, ${width} pixels, open original"><img width="${width}" src="${id}-${width}.png" alt="${name} at ${width} pixels"></a>`
			)
			.join('');
		return `<article id="${id}"><button class="open" aria-label="Compare sizes: ${name}"><span class="frame"><img src="${id}-1360.png" alt=""></span><span class="title"><small>${String(i + 1).padStart(2, '0')}</small>${name}<span>${kind}</span></span></button>
 <dialog aria-label="${name}"><header><h2>${name}</h2><button class="prev" aria-label="Previous site">←</button><button class="next" aria-label="Next site">→</button><button class="close">Close</button></header>
 <p>${note}</p><details><summary>Open an editable copy</summary><p>From <b>apps/web</b> with the local guest server running on port 5199. Edits disappear when you close the tab.</p><code>SHOWCASE_EDIT=${id} pnpm exec playwright test -c e2e/showcase/playwright.config.ts --headed</code></details>
 <div class="compare">${images}</div></dialog></article>`;
	});
	return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Atmo · Ten guest sites</title>
 <style>
 *{box-sizing:border-box}body{margin:0 auto;background:#f6f6f7;color:#18181b;padding:clamp(16px,4vw,70px);font:16px/1.45 system-ui,sans-serif;max-width:1800px}
 header,.title,nav{display:flex;align-items:center;gap:8px;flex-wrap:wrap}header{margin-bottom:28px}h1,h2{margin:0 auto 0 0;letter-spacing:-.05em;line-height:1.15}h1{font-size:clamp(34px,4vw,60px)}nav{background:#e4e4e7;padding:4px;border-radius:12px;gap:2px}
 button,summary{cursor:pointer}button{color:inherit;background:#e4e4e7;border:0;border-radius:9px;padding:8px 13px;font:inherit;font-size:14px;font-weight:550}button[aria-pressed=true]{background:white;box-shadow:0 1px 3px #0001}button:hover,summary:hover,.open:hover .title{color:#643ada}
 main{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:36px 2vw}article{min-width:0}.open{display:block;width:100%;text-align:left;background:none;padding:0}.frame{display:block;background:white;aspect-ratio:1.28;overflow:hidden;border-radius:10px;box-shadow:0 0 0 1px #0001,0 6px 16px #18181b08}img{display:block;width:100%;height:auto}.title{font-size:19px;font-weight:650;letter-spacing:-.035em;margin-top:12px}.title span,small,p,details{font-size:14px;font-weight:400;color:#52525b;letter-spacing:normal}.title span{margin-left:auto}small{font:13px monospace}
 main.phone{grid-template-columns:repeat(auto-fit,minmax(min(275px,100%),1fr))}.phone .frame{aspect-ratio:9/18}.phone .title span{width:100%;padding-left:24px}
 dialog{border:0;border-radius:16px;background:#f4f4f5;color:inherit;width:min(1640px,96vw);max-height:95dvh;padding:0 clamp(14px,2vw,36px) 28px}dialog::backdrop{background:#16161bbb}body:has(dialog[open]){overflow:hidden}dialog header{position:sticky;top:0;background:#f4f4f5;padding:16px 0;margin:0}dialog p{margin:0 0 10px}summary{font-weight:550}code{display:block;background:white;padding:12px;user-select:all;overflow-wrap:anywhere;border-radius:8px}.compare{display:grid;align-items:start;gap:1vw;grid-template-columns:1360fr 390fr 320fr;margin-top:20px}.compare a{display:block;cursor:zoom-in}.compare img{box-shadow:0 0 0 1px #0001}button:focus-visible,a:focus-visible{outline:3px solid #643ada;outline-offset:3px}
 @media(max-width:850px){main{grid-template-columns:1fr}.compare{grid-template-columns:390fr 320fr;gap:14px}.compare a:first-child{grid-column:span 2}h2{font-size:18px}.title span{font-size:12px}dialog button{padding:7px}}
 </style><header><h1>Ten guest sites</h1><nav aria-label="Preview width">${sizes.map((width) => `<button aria-pressed="${width === 1360}" data-width="${width}">${width} px</button>`).join('')}</nav></header>
 <main>${panels.join('')}</main>
 <script>
 const cards=[...document.querySelectorAll('article')],buttons=[...document.querySelectorAll('nav button')];
 for(const button of buttons)button.onclick=()=>{
 const width=button.dataset.width;
 for(const other of buttons)other.setAttribute('aria-pressed',String(other===button));
 document.querySelector('main').classList.toggle('phone',width!=='1360');
 for(const card of cards)card.querySelector('.frame img').src=card.id+'-'+width+'.png';
 };
 cards.forEach((card,i)=>{const modal=card.querySelector('dialog');
 const move=delta=>{modal.close();cards[(i+delta+cards.length)%cards.length].querySelector('.open').click()};
 card.querySelector('.open').onclick=()=>{modal.showModal();modal.scrollTop=0};
 modal.querySelector('.close').onclick=()=>modal.close();modal.querySelector('.prev').onclick=()=>move(-1);modal.querySelector('.next').onclick=()=>move(1);
 modal.onkeydown=e=>{if(e.key==='ArrowRight')move(1);if(e.key==='ArrowLeft')move(-1)};
 });
 </script></html>`;
}
