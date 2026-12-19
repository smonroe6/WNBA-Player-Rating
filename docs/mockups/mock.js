// mockup-only palette picker
(function(){var T=[["court","Court teal"],["sting97","Sting 1997–2003"],["sting04","Sting 2004–06"],["indigo","Indigo"],["forest","Forest"],["slate","Slate + orange"]];
var cur=(location.hash.match(/theme=(\w+)/)||[])[1]||(function(){try{return localStorage.getItem("mockTheme")}catch(e){}})()||(location.hash.match(/theme=(\w+)/)||[])[1]||"court";
function set(t){cur=t;if(t==="court")document.documentElement.removeAttribute("data-theme");else document.documentElement.setAttribute("data-theme",t);try{localStorage.setItem("mockTheme",t)}catch(e){}
document.querySelectorAll(".pal button").forEach(function(b){b.setAttribute("aria-pressed",b.dataset.t===t)})}
var d=document.createElement("div");d.className="pal";d.innerHTML="<span>Palette</span>"+T.map(function(x){return '<button data-t="'+x[0]+'">'+x[1]+"</button>"}).join("");
d.addEventListener("click",function(e){if(e.target.dataset.t)set(e.target.dataset.t)});document.body.appendChild(d);set(cur)})();
