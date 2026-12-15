export function Valley() {
  return (
    <svg className="valley" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 276 78" shapeRendering="crispEdges">
      <defs>
        <g id="pinheiro">
          <path fill="#302f28" d="M-1 0v-21h2V0z"/>
          <path fill="#164139" d="M-1-29h2v3h2v4h2v3H3v2h3v4h2v3H5v2h3v3h2v2H-9v-3h2v-3h3v-2h-4v-3h2v-3h2v-3h-2v-3h3v-3h2z"/>
          <path fill="#286354" d="M-1-29h1v8h-3v1h-3v-3h3v-3h2zm-3 12h2v3h-3v2h-3v-2h2v-3zm-3 9h4v2h-3v2h-3v-2h2z"/>
        </g>
        <g id="bosque"><use href="#pinheiro"/><use href="#pinheiro" x="15" y="4"/><use href="#pinheiro" x="28" y="-3"/></g>
      </defs>
      <g className="stars" fill="#fff1cd">
        <path d="M47 31h1v1h-1zM90 5h1v1h-1zM121 12h1v1h-1zM156 8h1v1h-1zM192 18h1v1h-1zM236 11h1v1h-1zM267 6h1v1h-1z"/>
        <path d="M111 22h1v3h-1zm-1 1h3v1h-3zM177 4h1v3h-1zm-1 1h3v1h-3zM227 17h1v3h-1zm-1 1h3v1h-3z"/>
      </g>
      <path className="moon" fill="#fff2cc" d="M130 12h12v3h-6v8h9v3h-3v2h-12v-3h-2V15h2z"/>
      <path className="sun" fill="#f1be67" d="M130 15h14v14h-14z"/>
      <path className="clouds" fill="#fff" d="M73 21h8v-3h10v2h6v2H73zM175 9h10V6h12v2h9v2h-31zm-45 16h13v-2h6v2h7v2h-26z"/>
      <g className="terrain">
      <path fill="#ccded4" d="M2 78v-5h19v-5h13v-7h11v-8h14v-6h8v-6h7v-5h7v-5h9v-4h7v6h6v6h7v5h9v7h11v-6h7v-6h7v-6h6v-5h7v-6h7v-5h9v6h8v5h9v8h10v7h10v-7h15v-9h18v-7h33v58z"/>
      <path fill="#a4c6b6" d="M38 78v-8h9v-6h20v-4h12v-5h13v-6h12v-5h6v-5h8v-5h9v5h6v5h9v5h16v-9h9v-6h6V23h8v5h9v8h10v7h17v-5h35v-7h24v47z"/>
      <path fill="#7eab96" d="M49 78v-5h11v-4h9v-4h12v-5h19v-3h14v-4h8v-3h7v-3h6v-3h7v-6h8v-4h5v4h6v6h7v4h11v7h56v-8h41v31z"/>
      <g opacity=".66" transform="translate(97 66) scale(.64)"><use href="#bosque"/><use href="#bosque" x="36" y="-8"/><use href="#bosque" x="88" y="-6"/><use href="#bosque" x="127" y="-10"/></g>
      <path fill="#529077" d="M40 78v-3h25v-4h27v-9h15v-3h28v4h28v-5h50V44h63v34z"/>
      <path fill="#7fb7ad" d="M75 69h124v9H75z"/>
      <path className="ripples" fill="#c4e0ca" d="M105 70h27v1h-27zm37 3h19v1h-19zm-20 3h14v1h-14z"/>
      <path fill="#366950" d="M133 74v-4h18v-6h13v-6h23v-4h34v-6h23v-7h32v37H151v-4z"/>
      <path fill="#91b450" d="M151 63h13v-6h23v-4h34v-6h25v3h-25v6h-32v4h-24v5h-14z"/>
      <use href="#bosque" transform="translate(166 58) scale(.75)"/>
      <path fill="#96603d" d="M188 39h30v15h-30z"/>
      <path fill="#613e32" d="M203 39h15v15h-15zm-11 5h7v10h-7zm18-16h4v10h-4z"/>
      <path fill="#423c32" d="M184 42v-4h4v-4h4v-4h17v3h4v4h5v3h3v3h-18v-3h-4v-4h-7v4h-4v2z"/>
      <path fill="#c76739" d="M184 38h4v-4h4v-4h17v3h-14v3h-4v3h-7z"/>
      </g>
      <path className="windows" fill="#ffda86" d="M193 45h4v4h-4zm12 0h4v5h-4zm6 0h4v5h-4z"/>
      <path className="smoke" fill="#fff" opacity=".8" d="M211 25h2v-3h-2zm2-6h4v-3h-4zm4-6h6v-3h-6z"/>
      <g className="terrain">
      <use href="#pinheiro" x="228" y="49"/><use href="#bosque" transform="translate(246 46) scale(1.28)"/>
      <path fill="#193f36" d="M160 78v-6h15v-4h21v-6h34v-5h18v-6h28v27z"/>
      <use href="#bosque" transform="translate(212 77) scale(.73)"/><use href="#pinheiro" transform="translate(266 79) scale(1.8)"/>
      <path fill="#366950" d="M22 78v-3h23v-3h22v-4h25v4h16v4h10v2z"/>
      <use href="#bosque" transform="translate(69 74) scale(.83)"/>
      </g>
    </svg>
  );
}
