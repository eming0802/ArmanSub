/* qrcode-generator 1.4.4 MIT (Kazuhiko Arase) */
var qrcode=function(){function i(t,r){function a(t,r){g=function(t){for(var r=new Array(t),e=0;e<t;e+=1){r[e]=new Array(t);for(var n=0;n<t;n+=1)r[e][n]=null}return r}(l=4*u+17),e(0,0),e(l-7,0),e(0,l-7),i(),o(),v(t,r),7<=u&&h(t),null==n&&(n=w(u,f,c)),d(n,r)}var u=t,f=y[r],g=null,l=0,n=null,c=[],s={},e=function(t,r){for(var e=-1;e<=7;e+=1)if(!(t+e<=-1||l<=t+e))for(var n=-1;n<=7;n+=1)r+n<=-1||l<=r+n||(g[t+e][r+n]=0<=e&&e<=6&&(0==n||6==n)||0<=n&&n<=6&&(0==e||6==e)||2<=e&&e<=4&&2<=n&&n<=4)},o=function(){for(var t=8;t<l-8;t+=1)null==g[t][6]&&(g[t][6]=t%2==0);for(var r=8;r<l-8;r+=1)null==g[6][r]&&(g[6][r]=r%2==0)},i=function(){for(var t=B.getPatternPosition(u),r=0;r<t.length;r+=1)for(var e=0;e<t.length;e+=1){var n=t[r],o=t[e];if(null==g[n][o])for(var i=-2;i<=2;i+=1)for(var a=-2;a<=2;a+=1)g[n+i][o+a]=-2==i||2==i||-2==a||2==a||0==i&&0==a}},h=function(t){for(var r=B.getBCHTypeNumber(u),e=0;e<18;e+=1){var n=!t&&1==(r>>e&1);g[Math.floor(e/3)][e%3+l-8-3]=n}for(e=0;e<18;e+=1){n=!t&&1==(r>>e&1);g[e%3+l-8-3][Math.floor(e/3)]=n}},v=function(t,r){for(var e=f<<3|r,n=B.getBCHTypeInfo(e),o=0;o<15;o+=1){var i=!t&&1==(n>>o&1);o<6?g[o][8]=i:o<8?g[o+1][8]=i:g[l-15+o][8]=i}for(o=0;o<15;o+=1){i=!t&&1==(n>>o&1);o<8?g[8][l-o-1]=i:o<9?g[8][15-o-1+1]=i:g[8][15-o-1]=i}g[l-8][8]=!t},d=function(t,r){for(var e=-1,n=l-1,o=7,i=0,a=B.getMaskFunction(r),u=l-1;0<u;u-=2)for(6==u&&(u-=1);;){for(var f=0;f<2;f+=1)if(null==g[n][u-f]){var c=!1;i<t.length&&(c=1==(t[i]>>>o&1)),a(n,u-f)&&(c=!c),g[n][u-f]=c,-1==(o-=1)&&(i+=1,o=7)}if((n+=e)<0||l<=n){n-=e,e=-e;break}}},w=function(t,r,e){for(var n=b.getRSBlocks(t,r),o=M(),i=0;i<e.length;i+=1){var a=e[i];o.put(a.getMode(),4),o.put(a.getLength(),B.getLengthInBits(a.getMode(),t)),a.write(o)}var u=0;for(i=0;i<n.length;i+=1)u+=n[i].dataCount;if(o.getLengthInBits()>8*u)throw"code length overflow. ("+o.getLengthInBits()+">"+8*u+")";for(o.getLengthInBits()+4<=8*u&&o.put(0,4);o.getLengthInBits()%8!=0;)o.putBit(!1);for(;!(o.getLengthInBits()>=8*u||(o.put(236,8),o.getLengthInBits()>=8*u));)o.put(17,8);return function(t,r){for(var e=0,n=0,o=0,i=new Array(r.length),a=new Array(r.length),u=0;u<r.length;u+=1){var f=r[u].dataCount,c=r[u].totalCount-f;n=Math.max(n,f),o=Math.max(o,c),i[u]=new Array(f);for(var g=0;g<i[u].length;g+=1)i[u][g]=255&t.getBuffer()[g+e];e+=f;var l=B.getErrorCorrectPolynomial(c),h=C(i[u],l.getLength()-1).mod(l);a[u]=new Array(l.getLength()-1);for(g=0;g<a[u].length;g+=1){var s=g+h.getLength()-a[u].length;a[u][g]=0<=s?h.getAt(s):0}}var v=0;for(g=0;g<r.length;g+=1)v+=r[g].totalCount;var d=new Array(v),w=0;for(g=0;g<n;g+=1)for(u=0;u<r.length;u+=1)g<i[u].length&&(d[w]=i[u][g],w+=1);for(g=0;g<o;g+=1)for(u=0;u<r.length;u+=1)g<a[u].length&&(d[w]=a[u][g],w+=1);return d}(o,n)};s.addData=function(t,r){var e=null;switch(r=r||"Byte"){case"Numeric":e=x(t);break;case"Alphanumeric":e=m(t);break;case"Byte":e=L(t);break;case"Kanji":e=D(t);break;default:throw"mode:"+r}c.push(e),n=null},s.isDark=function(t,r){if(t<0||l<=t||r<0||l<=r)throw t+","+r;return g[t][r]},s.getModuleCount=function(){return l},s.make=function(){if(u<1){for(var t=1;t<40;t++){for(var r=b.getRSBlocks(t,f),e=M(),n=0;n<c.length;n++){var o=c[n];e.put(o.getMode(),4),e.put(o.getLength(),B.getLengthInBits(o.getMode(),t)),o.write(e)}var i=0;for(n=0;n<r.length;n++)i+=r[n].dataCount;if(e.getLengthInBits()<=8*i)break}u=t}a(!1,function(){for(var t=0,r=0,e=0;e<8;e+=1){a(!0,e);var n=B.getLostPoint(s);(0==e||n<t)&&(t=n,r=e)}return r}())},s.createTableTag=function(t,r){t=t||2;var e="";e+='<table style="',e+=" border-width: 0px; border-style: none;",e+=" border-collapse: collapse;",e+=" padding: 0px; margin: "+(r=void 0===r?4*t:r)+"px;",e+='">',e+="<tbody>";for(var n=0;n<s.getModuleCount();n+=1){e+="<tr>";for(var o=0;o<s.getModuleCount();o+=1)e+='<td style="',e+=" border-width: 0px; border-style: none;",e+=" border-collapse: collapse;",e+=" padding: 0px; margin: 0px;",e+=" width: "+t+"px;",e+=" height: "+t+"px;",e+=" background-color: ",e+=s.isDark(n,o)?"#000000":"#ffffff",e+=";",e+='"/>';e+="</tr>"}return e+="</tbody>",e+="</table>"},s.createSvgTag=function(t,r,e,n){var o={};"object"==typeof t&&(t=(o=t).cellSize,r=o.margin,e=o.alt,n=o.title),t=t||2,r=void 0===r?4*t:r,(e="string"==typeof e?{text:e}:e||{}).text=e.text||null,e.id=e.text?e.id||"qrcode-description":null,(n="string"==typeof n?{text:n}:n||{}).text=n.text||null,n.id=n.text?n.id||"qrcode-title":null;var i,a,u,f,c=s.getModuleCount()*t+2*r,g="";for(f="l"+t+",0 0,"+t+" -"+t+",0 0,-"+t+"z ",g+='<svg version="1.1" xmlns="http://www.w3.org/2000/svg"',g+=o.scalable?"":' width="'+c+'px" height="'+c+'px"',g+=' viewBox="0 0 '+c+" "+c+'" ',g+=' preserveAspectRatio="xMinYMin meet"',g+=n.text||e.text?' role="img" aria-labelledby="'+p([n.id,e.id].join(" ").trim())+'"':"",g+=">",g+=n.text?'<title id="'+p(n.id)+'">'+p(n.text)+"</title>":"",g+=e.text?'<description id="'+p(e.id)+'">'+p(e.text)+"</description>":"",g+='<rect width="100%" height="100%" fill="white" cx="0" cy="0"/>',g+='<path d="',a=0;a<s.getModuleCount();a+=1)for(u=a*t+r,i=0;i<s.getModuleCount();i+=1)s.isDark(a,i)&&(g+="M"+(i*t+r)+","+u+f);return g+='" stroke="transparent" fill="black"/>',g+="</svg>"},s.createDataURL=function(o,t){o=o||2,t=void 0===t?4*o:t;var r=s.getModuleCount()*o+2*t,i=t,a=r-t;return I(r,r,function(t,r){if(i<=t&&t<a&&i<=r&&r<a){var e=Math.floor((t-i)/o),n=Math.floor((r-i)/o);return s.isDark(n,e)?0:1}return 1})},s.createImgTag=function(t,r,e){t=t||2,r=void 0===r?4*t:r;var n=s.getModuleCount()*t+2*r,o="";return o+="<img",o+=' src="',o+=s.createDataURL(t,r),o+='"',o+=' width="',o+=n,o+='"',o+=' height="',o+=n,o+='"',e&&(o+=' alt="',o+=p(e),o+='"'),o+="/>"};var p=function(t){for(var r="",e=0;e<t.length;e+=1){var n=t.charAt(e);switch(n){case"<":r+="&lt;";break;case">":r+="&gt;";break;case"&":r+="&amp;";break;case'"':r+="&quot;";break;default:r+=n}}return r};return s.createASCII=function(t,r){if((t=t||1)<2)return function(t){t=void 0===t?2:t;var r,e,n,o,i,a=1*s.getModuleCount()+2*t,u=t,f=a-t,c={"██":"█","█ ":"▀"," █":"▄","  ":" "},g={"██":"▀","█ ":"▀"," █":" ","  ":" "},l="";for(r=0;r<a;r+=2){for(n=Math.floor((r-u)/1),o=Math.floor((r+1-u)/1),e=0;e<a;e+=1)i="█",u<=e&&e<f&&u<=r&&r<f&&s.isDark(n,Math.floor((e-u)/1))&&(i=" "),u<=e&&e<f&&u<=r+1&&r+1<f&&s.isDark(o,Math.floor((e-u)/1))?i+=" ":i+="█",l+=t<1&&f<=r+1?g[i]:c[i];l+="\n"}return a%2&&0<t?l.substring(0,l.length-a-1)+Array(1+a).join("▀"):l.substring(0,l.length-1)}(r);t-=1,r=void 0===r?2*t:r;var e,n,o,i,a=s.getModuleCount()*t+2*r,u=r,f=a-r,c=Array(t+1).join("██"),g=Array(t+1).join("  "),l="",h="";for(e=0;e<a;e+=1){for(o=Math.floor((e-u)/t),h="",n=0;n<a;n+=1)i=1,u<=n&&n<f&&u<=e&&e<f&&s.isDark(o,Math.floor((n-u)/t))&&(i=0),h+=i?c:g;for(o=0;o<t;o+=1)l+=h+"\n"}return l.substring(0,l.length-1)},s.renderTo2dContext=function(t,r){r=r||2;for(var e=s.getModuleCount(),n=0;n<e;n++)for(var o=0;o<e;o++)t.fillStyle=s.isDark(n,o)?"black":"white",t.fillRect(n*r,o*r,r,r)},s}i.stringToBytes=(i.stringToBytesFuncs={default:function(t){for(var r=[],e=0;e<t.length;e+=1){var n=t.charCodeAt(e);r.push(255&n)}return r}}).default,i.createStringToBytes=function(u,f){var i=function(){function t(){var t=r.read();if(-1==t)throw"eof";return t}for(var r=S(u),e=0,n={};;){var o=r.read();if(-1==o)break;var i=t(),a=t()<<8|t();n[String.fromCharCode(o<<8|i)]=a,e+=1}if(e!=f)throw e+" != "+f;return n}(),a="?".charCodeAt(0);return function(t){for(var r=[],e=0;e<t.length;e+=1){var n=t.charCodeAt(e);if(n<128)r.push(n);else{var o=i[t.charAt(e)];"number"==typeof o?(255&o)==o?r.push(o):(r.push(o>>>8),r.push(255&o)):r.push(a)}}return r}};var r,t,a=1,u=2,o=4,f=8,y={L:1,M:0,Q:3,H:2},e=0,n=1,c=2,g=3,l=4,h=5,s=6,v=7,B=(r=[[],[6,18],[6,22],[6,26],[6,30],[6,34],[6,22,38],[6,24,42],[6,26,46],[6,28,50],[6,30,54],[6,32,58],[6,34,62],[6,26,46,66],[6,26,48,70],[6,26,50,74],[6,30,54,78],[6,30,56,82],[6,30,58,86],[6,34,62,90],[6,28,50,72,94],[6,26,50,74,98],[6,30,54,78,102],[6,28,54,80,106],[6,32,58,84,110],[6,30,58,86,114],[6,34,62,90,118],[6,26,50,74,98,122],[6,30,54,78,102,126],[6,26,52,78,104,130],[6,30,56,82,108,134],[6,34,60,86,112,138],[6,30,58,86,114,142],[6,34,62,90,118,146],[6,30,54,78,102,126,150],[6,24,50,76,102,128,154],[6,28,54,80,106,132,158],[6,32,58,84,110,136,162],[6,26,54,82,110,138,166],[6,30,58,86,114,142,170]],(t={}).getBCHTypeInfo=function(t){for(var r=t<<10;0<=d(r)-d(1335);)r^=1335<<d(r)-d(1335);return 21522^(t<<10|r)},t.getBCHTypeNumber=function(t){for(var r=t<<12;0<=d(r)-d(7973);)r^=7973<<d(r)-d(7973);return t<<12|r},t.getPatternPosition=function(t){return r[t-1]},t.getMaskFunction=function(t){switch(t){case e:return function(t,r){return(t+r)%2==0};case n:return function(t,r){return t%2==0};case c:return function(t,r){return r%3==0};case g:return function(t,r){return(t+r)%3==0};case l:return function(t,r){return(Math.floor(t/2)+Math.floor(r/3))%2==0};case h:return function(t,r){return t*r%2+t*r%3==0};case s:return function(t,r){return(t*r%2+t*r%3)%2==0};case v:return function(t,r){return(t*r%3+(t+r)%2)%2==0};default:throw"bad maskPattern:"+t}},t.getErrorCorrectPolynomial=function(t){for(var r=C([1],0),e=0;e<t;e+=1)r=r.multiply(C([1,w.gexp(e)],0));return r},t.getLengthInBits=function(t,r){if(1<=r&&r<10)switch(t){case a:return 10;case u:return 9;case o:case f:return 8;default:throw"mode:"+t}else if(r<27)switch(t){case a:return 12;case u:return 11;case o:return 16;case f:return 10;default:throw"mode:"+t}else{if(!(r<41))throw"type:"+r;switch(t){case a:return 14;case u:return 13;case o:return 16;case f:return 12;default:throw"mode:"+t}}},t.getLostPoint=function(t){for(var r=t.getModuleCount(),e=0,n=0;n<r;n+=1)for(var o=0;o<r;o+=1){for(var i=0,a=t.isDark(n,o),u=-1;u<=1;u+=1)if(!(n+u<0||r<=n+u))for(var f=-1;f<=1;f+=1)o+f<0||r<=o+f||0==u&&0==f||a==t.isDark(n+u,o+f)&&(i+=1);5<i&&(e+=3+i-5)}for(n=0;n<r-1;n+=1)for(o=0;o<r-1;o+=1){var c=0;t.isDark(n,o)&&(c+=1),t.isDark(n+1,o)&&(c+=1),t.isDark(n,o+1)&&(c+=1),t.isDark(n+1,o+1)&&(c+=1),0!=c&&4!=c||(e+=3)}for(n=0;n<r;n+=1)for(o=0;o<r-6;o+=1)t.isDark(n,o)&&!t.isDark(n,o+1)&&t.isDark(n,o+2)&&t.isDark(n,o+3)&&t.isDark(n,o+4)&&!t.isDark(n,o+5)&&t.isDark(n,o+6)&&(e+=40);for(o=0;o<r;o+=1)for(n=0;n<r-6;n+=1)t.isDark(n,o)&&!t.isDark(n+1,o)&&t.isDark(n+2,o)&&t.isDark(n+3,o)&&t.isDark(n+4,o)&&!t.isDark(n+5,o)&&t.isDark(n+6,o)&&(e+=40);var g=0;for(o=0;o<r;o+=1)for(n=0;n<r;n+=1)t.isDark(n,o)&&(g+=1);return e+=Math.abs(100*g/r/r-50)/5*10},t);function d(t){for(var r=0;0!=t;)r+=1,t>>>=1;return r}var w=function(){for(var r=new Array(256),e=new Array(256),t=0;t<8;t+=1)r[t]=1<<t;for(t=8;t<256;t+=1)r[t]=r[t-4]^r[t-5]^r[t-6]^r[t-8];for(t=0;t<255;t+=1)e[r[t]]=t;var n={glog:function(t){if(t<1)throw"glog("+t+")";return e[t]},gexp:function(t){for(;t<0;)t+=255;for(;256<=t;)t-=255;return r[t]}};return n}();function C(n,o){if(void 0===n.length)throw n.length+"/"+o;var r=function(){for(var t=0;t<n.length&&0==n[t];)t+=1;for(var r=new Array(n.length-t+o),e=0;e<n.length-t;e+=1)r[e]=n[e+t];return r}(),i={getAt:function(t){return r[t]},getLength:function(){return r.length},multiply:function(t){for(var r=new Array(i.getLength()+t.getLength()-1),e=0;e<i.getLength();e+=1)for(var n=0;n<t.getLength();n+=1)r[e+n]^=w.gexp(w.glog(i.getAt(e))+w.glog(t.getAt(n)));return C(r,0)},mod:function(t){if(i.getLength()-t.getLength()<0)return i;for(var r=w.glog(i.getAt(0))-w.glog(t.getAt(0)),e=new Array(i.getLength()),n=0;n<i.getLength();n+=1)e[n]=i.getAt(n);for(n=0;n<t.getLength();n+=1)e[n]^=w.gexp(w.glog(t.getAt(n))+r);return C(e,0).mod(t)}};return i}function p(){var e=[],o={writeByte:function(t){e.push(255&t)},writeShort:function(t){o.writeByte(t),o.writeByte(t>>>8)},writeBytes:function(t,r,e){r=r||0,e=e||t.length;for(var n=0;n<e;n+=1)o.writeByte(t[n+r])},writeString:function(t){for(var r=0;r<t.length;r+=1)o.writeByte(t.charCodeAt(r))},toByteArray:function(){return e},toString:function(){var t="";t+="[";for(var r=0;r<e.length;r+=1)0<r&&(t+=","),t+=e[r];return t+="]"}};return o}var k,A,b=(k=[[1,26,19],[1,26,16],[1,26,13],[1,26,9],[1,44,34],[1,44,28],[1,44,22],[1,44,16],[1,70,55],[1,70,44],[2,35,17],[2,35,13],[1,100,80],[2,50,32],[2,50,24],[4,25,9],[1,134,108],[2,67,43],[2,33,15,2,34,16],[2,33,11,2,34,12],[2,86,68],[4,43,27],[4,43,19],[4,43,15],[2,98,78],[4,49,31],[2,32,14,4,33,15],[4,39,13,1,40,14],[2,121,97],[2,60,38,2,61,39],[4,40,18,2,41,19],[4,40,14,2,41,15],[2,146,116],[3,58,36,2,59,37],[4,36,16,4,37,17],[4,36,12,4,37,13],[2,86,68,2,87,69],[4,69,43,1,70,44],[6,43,19,2,44,20],[6,43,15,2,44,16],[4,101,81],[1,80,50,4,81,51],[4,50,22,4,51,23],[3,36,12,8,37,13],[2,116,92,2,117,93],[6,58,36,2,59,37],[4,46,20,6,47,21],[7,42,14,4,43,15],[4,133,107],[8,59,37,1,60,38],[8,44,20,4,45,21],[12,33,11,4,34,12],[3,145,115,1,146,116],[4,64,40,5,65,41],[11,36,16,5,37,17],[11,36,12,5,37,13],[5,109,87,1,110,88],[5,65,41,5,66,42],[5,54,24,7,55,25],[11,36,12,7,37,13],[5,122,98,1,123,99],[7,73,45,3,74,46],[15,43,19,2,44,20],[3,45,15,13,46,16],[1,135,107,5,136,108],[10,74,46,1,75,47],[1,50,22,15,51,23],[2,42,14,17,43,15],[5,150,120,1,151,121],[9,69,43,4,70,44],[17,50,22,1,51,23],[2,42,14,19,43,15],[3,141,113,4,142,114],[3,70,44,11,71,45],[17,47,21,4,48,22],[9,39,13,16,40,14],[3,135,107,5,136,108],[3,67,41,13,68,42],[15,54,24,5,55,25],[15,43,15,10,44,16],[4,144,116,4,145,117],[17,68,42],[17,50,22,6,51,23],[19,46,16,6,47,17],[2,139,111,7,140,112],[17,74,46],[7,54,24,16,55,25],[34,37,13],[4,151,121,5,152,122],[4,75,47,14,76,48],[11,54,24,14,55,25],[16,45,15,14,46,16],[6,147,117,4,148,118],[6,73,45,14,74,46],[11,54,24,16,55,25],[30,46,16,2,47,17],[8,132,106,4,133,107],[8,75,47,13,76,48],[7,54,24,22,55,25],[22,45,15,13,46,16],[10,142,114,2,143,115],[19,74,46,4,75,47],[28,50,22,6,51,23],[33,46,16,4,47,17],[8,152,122,4,153,123],[22,73,45,3,74,46],[8,53,23,26,54,24],[12,45,15,28,46,16],[3,147,117,10,148,118],[3,73,45,23,74,46],[4,54,24,31,55,25],[11,45,15,31,46,16],[7,146,116,7,147,117],[21,73,45,7,74,46],[1,53,23,37,54,24],[19,45,15,26,46,16],[5,145,115,10,146,116],[19,75,47,10,76,48],[15,54,24,25,55,25],[23,45,15,25,46,16],[13,145,115,3,146,116],[2,74,46,29,75,47],[42,54,24,1,55,25],[23,45,15,28,46,16],[17,145,115],[10,74,46,23,75,47],[10,54,24,35,55,25],[19,45,15,35,46,16],[17,145,115,1,146,116],[14,74,46,21,75,47],[29,54,24,19,55,25],[11,45,15,46,46,16],[13,145,115,6,146,116],[14,74,46,23,75,47],[44,54,24,7,55,25],[59,46,16,1,47,17],[12,151,121,7,152,122],[12,75,47,26,76,48],[39,54,24,14,55,25],[22,45,15,41,46,16],[6,151,121,14,152,122],[6,75,47,34,76,48],[46,54,24,10,55,25],[2,45,15,64,46,16],[17,152,122,4,153,123],[29,74,46,14,75,47],[49,54,24,10,55,25],[24,45,15,46,46,16],[4,152,122,18,153,123],[13,74,46,32,75,47],[48,54,24,14,55,25],[42,45,15,32,46,16],[20,147,117,4,148,118],[40,75,47,7,76,48],[43,54,24,22,55,25],[10,45,15,67,46,16],[19,148,118,6,149,119],[18,75,47,31,76,48],[34,54,24,34,55,25],[20,45,15,61,46,16]],(A={}).getRSBlocks=function(t,r){var e=function(t,r){switch(r){case y.L:return k[4*(t-1)+0];case y.M:return k[4*(t-1)+1];case y.Q:return k[4*(t-1)+2];case y.H:return k[4*(t-1)+3];default:return}}(t,r);if(void 0===e)throw"bad rs block @ typeNumber:"+t+"/errorCorrectionLevel:"+r;for(var n,o,i=e.length/3,a=[],u=0;u<i;u+=1)for(var f=e[3*u+0],c=e[3*u+1],g=e[3*u+2],l=0;l<f;l+=1)a.push((n=g,o=void 0,(o={}).totalCount=c,o.dataCount=n,o));return a},A),M=function(){var e=[],n=0,o={getBuffer:function(){return e},getAt:function(t){var r=Math.floor(t/8);return 1==(e[r]>>>7-t%8&1)},put:function(t,r){for(var e=0;e<r;e+=1)o.putBit(1==(t>>>r-e-1&1))},getLengthInBits:function(){return n},putBit:function(t){var r=Math.floor(n/8);e.length<=r&&e.push(0),t&&(e[r]|=128>>>n%8),n+=1}};return o},x=function(t){var r=a,n=t,e={getMode:function(){return r},getLength:function(t){return n.length},write:function(t){for(var r=n,e=0;e+2<r.length;)t.put(o(r.substring(e,e+3)),10),e+=3;e<r.length&&(r.length-e==1?t.put(o(r.substring(e,e+1)),4):r.length-e==2&&t.put(o(r.substring(e,e+2)),7))}},o=function(t){for(var r=0,e=0;e<t.length;e+=1)r=10*r+i(t.charAt(e));return r},i=function(t){if("0"<=t&&t<="9")return t.charCodeAt(0)-"0".charCodeAt(0);throw"illegal char :"+t};return e},m=function(t){var r=u,n=t,e={getMode:function(){return r},getLength:function(t){return n.length},write:function(t){for(var r=n,e=0;e+1<r.length;)t.put(45*o(r.charAt(e))+o(r.charAt(e+1)),11),e+=2;e<r.length&&t.put(o(r.charAt(e)),6)}},o=function(t){if("0"<=t&&t<="9")return t.charCodeAt(0)-"0".charCodeAt(0);if("A"<=t&&t<="Z")return t.charCodeAt(0)-"A".charCodeAt(0)+10;switch(t){case" ":return 36;case"$":return 37;case"%":return 38;case"*":return 39;case"+":return 40;case"-":return 41;case".":return 42;case"/":return 43;case":":return 44;default:throw"illegal char :"+t}};return e},L=function(t){var r=o,e=i.stringToBytes(t),n={getMode:function(){return r},getLength:function(t){return e.length},write:function(t){for(var r=0;r<e.length;r+=1)t.put(e[r],8)}};return n},D=function(t){var r=f,e=i.stringToBytesFuncs.SJIS;if(!e)throw"sjis not supported.";!function(){var t=e("友");if(2!=t.length||38726!=(t[0]<<8|t[1]))throw"sjis not supported."}();var o=e(t),n={getMode:function(){return r},getLength:function(t){return~~(o.length/2)},write:function(t){for(var r=o,e=0;e+1<r.length;){var n=(255&r[e])<<8|255&r[e+1];if(33088<=n&&n<=40956)n-=33088;else{if(!(57408<=n&&n<=60351))throw"illegal char at "+(e+1)+"/"+n;n-=49472}n=192*(n>>>8&255)+(255&n),t.put(n,13),e+=2}if(e<r.length)throw"illegal char at "+(e+1)}};return n},S=function(t){var e=t,n=0,o=0,i=0,r={read:function(){for(;i<8;){if(n>=e.length){if(0==i)return-1;throw"unexpected end of file./"+i}var t=e.charAt(n);if(n+=1,"="==t)return i=0,-1;t.match(/^\s$/)||(o=o<<6|a(t.charCodeAt(0)),i+=6)}var r=o>>>i-8&255;return i-=8,r}},a=function(t){if(65<=t&&t<=90)return t-65;if(97<=t&&t<=122)return t-97+26;if(48<=t&&t<=57)return t-48+52;if(43==t)return 62;if(47==t)return 63;throw"c:"+t};return r},I=function(t,r,e){for(var n=function(t,r){var n=t,o=r,l=new Array(t*r),e={setPixel:function(t,r,e){l[r*n+t]=e},write:function(t){t.writeString("GIF87a"),t.writeShort(n),t.writeShort(o),t.writeByte(128),t.writeByte(0),t.writeByte(0),t.writeByte(0),t.writeByte(0),t.writeByte(0),t.writeByte(255),t.writeByte(255),t.writeByte(255),t.writeString(","),t.writeShort(0),t.writeShort(0),t.writeShort(n),t.writeShort(o),t.writeByte(0);var r=i(2);t.writeByte(2);for(var e=0;255<r.length-e;)t.writeByte(255),t.writeBytes(r,e,255),e+=255;t.writeByte(r.length-e),t.writeBytes(r,e,r.length-e),t.writeByte(0),t.writeString(";")}},i=function(t){for(var r=1<<t,e=1+(1<<t),n=t+1,o=h(),i=0;i<r;i+=1)o.add(String.fromCharCode(i));o.add(String.fromCharCode(r)),o.add(String.fromCharCode(e));var a=p(),u=function(t){var e=t,n=0,o=0,r={write:function(t,r){if(t>>>r!=0)throw"length over";for(;8<=n+r;)e.writeByte(255&(t<<n|o)),r-=8-n,t>>>=8-n,n=o=0;o|=t<<n,n+=r},flush:function(){0<n&&e.writeByte(o)}};return r}(a);u.write(r,n);var f=0,c=String.fromCharCode(l[f]);for(f+=1;f<l.length;){var g=String.fromCharCode(l[f]);f+=1,o.contains(c+g)?c+=g:(u.write(o.indexOf(c),n),o.size()<4095&&(o.size()==1<<n&&(n+=1),o.add(c+g)),c=g)}return u.write(o.indexOf(c),n),u.write(e,n),u.flush(),a.toByteArray()},h=function(){var r={},e=0,n={add:function(t){if(n.contains(t))throw"dup key:"+t;r[t]=e,e+=1},size:function(){return e},indexOf:function(t){return r[t]},contains:function(t){return void 0!==r[t]}};return n};return e}(t,r),o=0;o<r;o+=1)for(var i=0;i<t;i+=1)n.setPixel(i,o,e(i,o));var a=p();n.write(a);for(var u=function(){function e(t){a+=String.fromCharCode(r(63&t))}var n=0,o=0,i=0,a="",t={},r=function(t){if(t<0);else{if(t<26)return 65+t;if(t<52)return t-26+97;if(t<62)return t-52+48;if(62==t)return 43;if(63==t)return 47}throw"n:"+t};return t.writeByte=function(t){for(n=n<<8|255&t,o+=8,i+=1;6<=o;)e(n>>>o-6),o-=6},t.flush=function(){if(0<o&&(e(n<<6-o),o=n=0),i%3!=0)for(var t=3-i%3,r=0;r<t;r+=1)a+="="},t.toString=function(){return a},t}(),f=a.toByteArray(),c=0;c<f.length;c+=1)u.writeByte(f[c]);return u.flush(),"data:image/gif;base64,"+u};return i}();qrcode.stringToBytesFuncs["UTF-8"]=function(t){return function(t){for(var r=[],e=0;e<t.length;e++){var n=t.charCodeAt(e);n<128?r.push(n):n<2048?r.push(192|n>>6,128|63&n):n<55296||57344<=n?r.push(224|n>>12,128|n>>6&63,128|63&n):(e++,n=65536+((1023&n)<<10|1023&t.charCodeAt(e)),r.push(240|n>>18,128|n>>12&63,128|n>>6&63,128|63&n))}return r}(t)},function(t){"function"==typeof define&&define.amd?define([],t):"object"==typeof exports&&(module.exports=t())}(function(){return qrcode});
(function () {
  "use strict";
  var DATA = null;
  var GROUPS = [];
  var built = false;

  function el(tag, attrs) {
    var node = document.createElement(tag);
    attrs = attrs || {};
    Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === undefined || v === null || v === false) return;
      if (k === "class") node.className = v;
      else if (k === "text") node.textContent = v;
      else if (k.indexOf("on") === 0) node.addEventListener(k.slice(2), v);
      else node.setAttribute(k, v === true ? "" : v);
    });
    function appendChild(c) {
      if (c === null || c === undefined || c === false) return;
      if (Array.isArray(c)) { c.forEach(appendChild); return; }
      node.append(c instanceof Node ? c : document.createTextNode(String(c)));
    }
    for (var i = 2; i < arguments.length; i++) appendChild(arguments[i]);
    return node;
  }
  function icon(name) {
    var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    var use = document.createElementNS("http://www.w3.org/2000/svg", "use");
    use.setAttribute("href", "#i-" + name);
    svg.append(use);
    return svg;
  }
  function copyText(text, btn) {
    function done() {
      if (!btn) return;
      var old = btn.textContent;
      btn.textContent = "已复制";
      setTimeout(function () { btn.textContent = old; }, 1500);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallback(); });
    } else fallback();
    function fallback() {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.append(ta);
      ta.select();
      try { document.execCommand("copy"); } catch (e) { /* ignore */ }
      ta.remove();
      done();
    }
  }
  function api(method, body) {
    return fetch("/app/sub-groups.json", {
      method: method,
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: body ? JSON.stringify(body) : undefined
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) {
        if (!r.ok) throw new Error(d.error || ("请求失败 " + r.status));
        return d;
      });
    });
  }
  function regionOf(cc) {
    return DATA.regions.filter(function (r) { return r.cc === cc; })[0];
  }
  function regionName(r) {
    var lang = "zh";
    try { lang = localStorage.getItem("arman-lang") === "en" ? "en" : "zh"; } catch (e) {}
    return lang === "en" ? (r.name_en || r.name) : r.name;
  }
  function groupUrl(g) {
    return location.origin + "/app/sub/" + encodeURIComponent(g.id);
  }
  function nodeLink(r) {
    var q = new URLSearchParams({
      encryption: "none", security: "tls", sni: DATA.host,
      type: "ws", host: DATA.host, path: "/ws/" + r.cc.toLowerCase() + "-" + DATA.path_secret
    });
    return "vless://" + DATA.uuid + "@" + DATA.host + ":443?" + q.toString() +
      "#" + encodeURIComponent(r.flag + " " + r.name + " Firefox");
  }

  function injectStyle() {
    if (document.getElementById("sub-style")) return;
    var link = el("link", { id: "sub-style", rel: "stylesheet", href: "/app/sub.css" });
    document.head.append(link);
  }

  function build() {
    if (built || !DATA) return;
    var nav = document.querySelector(".nav");
    var overviewBtn = nav && nav.querySelector('[data-view="overview"]');
    var overviewView = document.getElementById("view-overview");
    if (!nav || !overviewBtn || !overviewView) return;
    built = true;
    injectStyle();

    var sprite = document.querySelector(".icon-sprite");
    function addSymbol(id, d) {
      if (!sprite || document.getElementById(id)) return;
      var sym = document.createElementNS("http://www.w3.org/2000/svg", "symbol");
      sym.id = id;
      sym.setAttribute("viewBox", "0 0 24 24");
      var path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", d);
      sym.append(path);
      sprite.append(sym);
    }
    addSymbol("i-sub", "M10.6 13.4a4 4 0 0 0 5.7 0l3-3a4 4 0 1 0-5.7-5.7l-1.5 1.5 1.4 1.4 1.5-1.5a2 2 0 1 1 2.9 2.9l-3 3a2 2 0 0 1-2.9 0zM13.4 10.6a4 4 0 0 0-5.7 0l-3 3a4 4 0 1 0 5.7 5.7l1.5-1.5-1.4-1.4-1.5 1.5a2 2 0 1 1-2.9-2.9l3-3a2 2 0 0 1 2.9 0z");
    addSymbol("i-search", "M15.5 14h-.79l-.28-.27a6.5 6.5 0 1 0-.7.7l.27.28v.79l5 4.99L20.49 19zm-6 0A4.5 4.5 0 1 1 14 9.5 4.5 4.5 0 0 1 9.5 14z");
    addSymbol("i-eye", "M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5zM12 17a5 5 0 1 1 0-10 5 5 0 0 1 0 10zm0-8a3 3 0 1 0 0 6 3 3 0 0 0 0-6z");
    addSymbol("i-qr", "M3 11h8V3H3v8zm2-6h4v4H5V5zM3 21h8v-8H3v8zm2-6h4v4H5v-4zM13 3v8h8V3h-8zm6 6h-4V5h4v4zM13 13h2v2h-2v-2zm4 0h2v2h-2v-2zm-4 4h2v2h-2v-2zm4 2h2v2h-2v-2zm2-2h2v2h-2v-2z");
    addSymbol("i-edit", "M3 17.25V21h3.75L17.81 9.94l-3.75-3.75zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75z");
    addSymbol("i-trash", "M6 19a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7H6zM19 4h-3.5l-1-1h-5l-1 1H5v2h14z");
    addSymbol("i-folder", "M10 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-8z");
    addSymbol("i-link", "M10.6 13.4a4 4 0 0 0 5.7 0l3-3a4 4 0 1 0-5.7-5.7l-1.5 1.5 1.4 1.4 1.5-1.5a2 2 0 1 1 2.9 2.9l-3 3a2 2 0 0 1-2.9 0zM13.4 10.6a4 4 0 0 0-5.7 0l-3 3a4 4 0 1 0 5.7 5.7l1.5-1.5-1.4-1.4-1.5 1.5a2 2 0 1 1-2.9-2.9l3-3a2 2 0 0 1 2.9 0z");
    addSymbol("i-box", "M12 2 3 7v10l9 5 9-5V7l-9-5zm0 2.3L18.7 8 12 11.7 5.3 8 12 4.3zM5 9.7l6 3.3v6.7l-6-3.3V9.7zm14 0v6.7l-6 3.3V13l6-3.3z");
    addSymbol("i-bolt", "M13 2 4.5 13.5H11L9.5 22 19 10h-6.5L13 2z");
    addSymbol("i-tri", "M12 3 22 20H2L12 3zm0 4.2L5.8 18h12.4L12 7.2z");
    addSymbol("i-code", "M8.7 6.7 4.4 11l4.3 4.3-1.4 1.4L1.6 11l5.7-5.7 1.4 1.4zm6.6 0 1.4-1.4 5.7 5.7-5.7 5.7-1.4-1.4 4.3-4.3-4.3-4.3z");
    addSymbol("i-monitor", "M3 4h18a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1h-7v2h3v2H7v-2h3v-2H3a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zm1 2v9h16V6H4z");
    addSymbol("i-copy", "M16 1H4a2 2 0 0 0-2 2v14h2V3h12zm3 4H8a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2zm0 16H8V7h11z");

    var navBtn = el("button", { class: "nav-item", "data-view": "subscription" },
      icon("sub"), el("span", { text: "订阅" }));
    overviewBtn.after(navBtn);

    var searchInput = el("input", { type: "search", placeholder: "搜索名称、备注或 ID" });
    var countChip = el("span", { class: "chip", text: "0" });
    var addBtn = el("button", { class: "btn primary sm sub-add-btn", type: "button", text: "新增" });
    var listWrap = el("div", { class: "sub-list" });

    var view = el("section", { id: "view-subscription", class: "view", hidden: true },
      el("article", { class: "card" },
        el("div", { class: "sub-head" },
          el("h3", { text: "我的订阅组" }),
          countChip,
          el("span", { class: "sub-spacer" }),
          addBtn),
        el("div", { class: "sub-search" }, icon("search"), searchInput)),
      listWrap);
    overviewView.after(view);

    function renderList() {
      countChip.textContent = String(GROUPS.length);
      listWrap.replaceChildren();
      var kw = searchInput.value.trim().toLowerCase();
      var shown = GROUPS.filter(function (g) {
        if (!kw) return true;
        var hay = (g.name + " " + g.id + " " + g.regions.map(function (cc) {
          var r = regionOf(cc); return cc + " " + (r ? r.name : "");
        }).join(" ")).toLowerCase();
        return hay.indexOf(kw) >= 0;
      });
      if (!GROUPS.length) return; // 未建订阅组只显示搜索框及以上
      if (!shown.length) {
        listWrap.append(el("p", { class: "muted", text: "没有匹配的订阅组" }));
        return;
      }
      shown.forEach(function (g) {
        var url = groupUrl(g);
        var eyeBtn = el("button", { class: "btn ghost icon", type: "button", title: "查看节点" }, icon("eye"));
        eyeBtn.addEventListener("click", function () { openPreview(g); });
        var qrBtn = el("button", { class: "btn ghost icon", type: "button", title: "生成二维码" }, icon("qr"));
        qrBtn.addEventListener("click", function () { openQr(g); });
        var editBtn = el("button", { class: "btn ghost icon", type: "button", title: "编辑" }, icon("edit"));
        editBtn.addEventListener("click", function () { openEditor(g); });
        var delBtn = el("button", { class: "btn ghost icon danger", type: "button", title: "删除" }, icon("trash"));
        delBtn.addEventListener("click", function () {
          if (!confirm("删除订阅组「" + g.name + "」？旧链接立即失效。")) return;
          var before = GROUPS.slice();
          GROUPS = GROUPS.filter(function (x) { return x.id !== g.id; });
          renderList();
          api("DELETE", { id: g.id }).catch(function (e) { GROUPS = before; renderList(); alert(e.message); });
        });
        var toggle = el("input", { type: "checkbox" });
        toggle.checked = g.enabled !== false;
        var toggleText = el("span", { class: "sub-switch-text", text: toggle.checked ? "启用" : "停用" });
        toggle.addEventListener("change", function () {
          toggleText.textContent = toggle.checked ? "启用" : "停用";
          api("PUT", { id: g.id, enabled: toggle.checked }).then(function (d) {
            GROUPS = d.groups || GROUPS;
          }).catch(function (e) { alert(e.message); toggle.checked = !toggle.checked; });
        });
        var copyBtn = el("button", { class: "btn primary sm sub-copy-btn", type: "button" }, icon("copy"), el("span", { text: "复制订阅" }));
        copyBtn.addEventListener("click", function () { openCopy(g); });

        listWrap.append(el("article", { class: "card sub-group-card" },
          el("span", { class: "chip", text: "订阅组" }),
          el("h3", { class: "sub-group-name", text: g.name }),
          el("p", { class: "muted", text: g.regions.length + " 个地区节点" }),
          el("div", { class: "sub-group-actions" }, eyeBtn, qrBtn, editBtn, delBtn),
          el("div", { class: "sub-inner" },
            el("div", { class: "sub-row" },
              el("span", { text: "启用状态" }),
              el("span", { class: "sub-switch-wrap" },
                el("label", { class: "switch" }, toggle, el("span", {})),
                toggleText))),
          el("div", { class: "sub-divider" }),
          copyBtn));
      });
    }
    searchInput.addEventListener("input", renderList);

    function loadGroups() {
      return api("GET").then(function (d) {
        GROUPS = d.groups || [];
        renderList();
      }).catch(function () { renderList(); });
    }

    function openDialog(title, subtitle, bodyNodes, confirmText, onConfirm, hideCancel) {
      var dlg = el("dialog", { class: "sub-dialog" });
      var cancelBtn = el("button", { class: "btn", type: "button", text: "取消" });
      cancelBtn.addEventListener("click", function () { dlg.close(); });
      var okBtn = el("button", { class: "btn primary", type: "button", text: confirmText });
      okBtn.addEventListener("click", function () { onConfirm(dlg, okBtn); });
      dlg.append(el("div", { class: "dialog-body" },
        el("div", { class: "dialog-head" },
          el("span", { class: "avatar sub-avatar" }, icon("folder")),
          el("div", {},
            el("h3", { class: "sub-dialog-title", text: title }),
            el("p", { class: "muted small sub-dialog-sub", text: subtitle }))),
        bodyNodes,
        el("div", { class: "dialog-actions" }, hideCancel ? null : cancelBtn, okBtn)));
      dlg.addEventListener("close", function () { dlg.remove(); });
      document.body.append(dlg);
      dlg.showModal();
      return dlg;
    }

    function openEditor(group) {
      var editing = !!group;
      var nameInput = el("input", { type: "text", placeholder: "例如：家庭共享", value: editing ? group.name : "" });
      var idInput = el("input", {
        type: "text", placeholder: "如: home, game（限字母、数字、-、_，最多 32）",
        value: editing ? group.id : "", maxlength: "32"
      });
      var selected = {};
      DATA.regions.forEach(function (r) {
        selected[r.cc] = editing ? group.regions.indexOf(r.cc) >= 0 : false;
      });
      var regionSearch = el("input", { type: "search", placeholder: "搜索地区节点" });
      var grid = el("div", { class: "sub-region-grid" });
      var checks = {};
      DATA.regions.forEach(function (r) {
        var input = el("input", { type: "checkbox" });
        input.checked = !!selected[r.cc];
        checks[r.cc] = input;
        input.addEventListener("change", function () { selected[r.cc] = input.checked; });
        var label = el("label", { class: "check", title: r.name }, input,
          el("span", { text: r.flag + " " + regionName(r) }));
        label.dataset.search = (r.cc + " " + r.name + " " + (r.name_en || "")).toLowerCase();
        grid.append(label);
      });
      regionSearch.addEventListener("input", function () {
        var kw = regionSearch.value.trim().toLowerCase();
        Array.prototype.forEach.call(grid.children, function (label) {
          label.hidden = !!kw && label.dataset.search.indexOf(kw) < 0;
        });
      });
      function setAll(v) {
        DATA.regions.forEach(function (r) {
          selected[r.cc] = v;
          checks[r.cc].checked = v;
        });
      }
      var allBtn = el("button", { class: "btn ghost sm sub-select-btn", type: "button", text: "全选" });
      allBtn.addEventListener("click", function () { setAll(true); });
      var noneBtn = el("button", { class: "btn ghost sm sub-select-btn", type: "button", text: "全不选" });
      noneBtn.addEventListener("click", function () { setAll(false); });

      var body = [
        el("label", { class: "field" }, el("span", { text: "订阅组名称" }), nameInput),
        el("label", { class: "field" }, el("span", { text: "自定义 ID（可选）" }), idInput,
          el("span", { class: "muted small", text: "订阅链接中的 ID；留空则使用系统生成的 ID，修改后旧链接立即失效" })),
        el("div", { class: "sub-divider tight" }),
        el("div", { class: "sub-tabs" }, el("span", { class: "sub-tab", text: "🧩 组合订阅" })),
        el("div", { class: "sub-row" },
          el("strong", { text: "选择地区节点" }),
          el("span", {}, allBtn, noneBtn)),
        el("div", { class: "sub-search flush" }, icon("search"), regionSearch),
        grid
      ];
      openDialog(editing ? "编辑订阅组" : "新增订阅组",
        "统一管理订阅组基础信息、节点来源和处理规则。", body, "确认",
        function (dlg, okBtn) {
          var name = nameInput.value.trim();
          var id = idInput.value.trim();
          var regions = DATA.regions.filter(function (r) { return selected[r.cc]; })
            .map(function (r) { return r.cc; });
          if (!name) { alert("请填写订阅组名称"); nameInput.focus(); return; }
          if (id && !/^[A-Za-z0-9_-]{1,32}$/.test(id)) {
            alert("ID 限字母、数字、-、_，最多 32 位"); idInput.focus(); return;
          }
          if (!regions.length) { alert("至少选择一个地区节点"); return; }
          if (!id) {
            var chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
            var buf = new Uint8Array(12);
            crypto.getRandomValues(buf);
            id = Array.from(buf, function (b) { return chars[b % chars.length]; }).join("");
          }
          var payload = { name: name, id: id, regions: regions };
          var before = GROUPS.slice();
          if (editing) {
            GROUPS = GROUPS.map(function (g) {
              return g.id === group.id ? Object.assign({}, g, payload) : g;
            });
          } else {
            GROUPS = [Object.assign({ enabled: true, count: 0, logs: [], created: Date.now() }, payload)].concat(GROUPS);
          }
          dlg.close();
          renderList();
          var req = editing
            ? api("PUT", Object.assign({ oldId: group.id }, payload))
            : api("POST", payload);
          req.then(function (d) {
            if (d.groups) { GROUPS = d.groups; renderList(); }
          }).catch(function (e) {
            GROUPS = before;
            renderList();
            alert(e.message);
          });
        });
    }
    addBtn.addEventListener("click", function () { openEditor(null); });


    function openCopy(g) {
      var base = groupUrl(g);
      var formats = [
        ["默认（自动探测）", "link", base],
        ["Clash", "link", base + "?format=clash"],
        ["Sing-Box 新版 1.14+", "box", base + "?format=singbox-new"],
        ["Sing-Box 旧版 1.12–1.13", "box", base + "?format=singbox-old"],
        ["Surge", "bolt", base + "?format=surge"],
        ["Loon", "tri", base + "?format=loon"],
        ["V2Ray / Base64", "code", base + "?format=base64"],
        ["Quantumult X", "monitor", base + "?format=quanx"]
      ];
      var rows = formats.map(function (f) {
        var btn = el("button", { class: "btn sm sub-fmt-copy", type: "button", text: "复制" });
        btn.addEventListener("click", function () { copyText(f[2], btn); });
        return el("div", { class: "sub-fmt-row" },
          el("span", { class: "sub-fmt-icon" }, icon(f[1])),
          el("span", { class: "sub-fmt-name", text: f[0] }), btn);
      });
      var body = [
        el("p", { class: "muted sub-copy-note", text: "如果您使用的客户端有特殊格式要求，请点选对应的专用链接进行复制。" }),
        el("p", { class: "muted sub-copy-note", text: "通用链接默认按 sing-box 新版 1.14+ 生成；1.12–1.13 请复制旧版链接。" })
      ].concat(rows);
      openDialog("复制订阅链接", "", body, "确认", function (dlg) { dlg.close(); });
    }

    function openPreview(g) {
      var rows = g.regions.map(function (cc) {
        var r = regionOf(cc);
        if (!r) return null;
        var btn = el("button", { class: "btn sm", type: "button", text: "复制节点" });
        btn.addEventListener("click", function () { copyText(nodeLink(r), btn); });
        return el("div", { class: "sub-link-row" },
          el("span", { class: "sub-link-name", text: r.flag + " " + regionName(r) }),
          el("span", { class: "chip", text: r.cc }), btn);
      }).filter(Boolean);
      var linkInput = el("input", { type: "text", readonly: true, value: groupUrl(g), class: "mono" });
      linkInput.addEventListener("focus", function () { linkInput.select(); });
      openDialog(g.name, g.regions.length + " 个地区节点",
        [el("label", { class: "field" }, el("span", { text: "订阅链接" }), linkInput)].concat(rows),
        "关闭", function (dlg) { dlg.close(); }, true);
    }


    function openQr(g) {
      var url = groupUrl(g);
      var qr = qrcode(0, "M");
      qr.addData(url);
      qr.make();
      var count = qr.getModuleCount();
      var scale = 8;
      var canvas = el("canvas", { class: "sub-qr-canvas", width: count * scale, height: count * scale });
      var ctx = canvas.getContext("2d");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = "#000000";
      for (var r = 0; r < count; r++) {
        for (var c = 0; c < count; c++) {
          if (qr.isDark(r, c)) ctx.fillRect(c * scale, r * scale, scale, scale);
        }
      }
      var linkInput = el("input", { type: "text", readonly: true, value: url, class: "mono" });
      linkInput.addEventListener("focus", function () { linkInput.select(); });
      openDialog(g.name, "订阅二维码",
        [el("div", { class: "sub-qr-wrap" }, canvas),
         el("label", { class: "field" }, el("span", { text: "订阅链接" }), linkInput)],
        "关闭", function (dlg) { dlg.close(); }, true);
    }

    function showSub() {
      document.querySelectorAll(".view").forEach(function (v) { v.hidden = v.id !== "view-subscription"; });
      document.querySelectorAll(".nav-item").forEach(function (item) {
        item.classList.toggle("active", item.dataset.view === "subscription");
      });
      var title = document.getElementById("page-title");
      var sub = document.getElementById("page-sub");
      if (title) title.textContent = "订阅";
      if (sub) { sub.textContent = "管理订阅组"; sub.hidden = false; }
      document.title = "订阅 · Arman VPN";
      if (location.hash !== "#subscription") history.replaceState(null, "", "#subscription");
      var app = document.getElementById("app");
      if (app) app.classList.remove("nav-open");
      document.body.classList.remove("no-scroll");
      loadGroups();
    }
    window.addEventListener("arman-lang-change", function () { renderList(); });
    navBtn.addEventListener("click", showSub);
    window.addEventListener("hashchange", function () {
      if (location.hash === "#subscription") showSub();
    });
    loadGroups();
    if (location.hash === "#subscription") showSub();
  }

  function tryLoad() {
    if (built) return;
    fetch("/app/sub-data.json", { credentials: "same-origin" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (d && d.regions) { DATA = d; build(); }
      })
      .catch(function () { /* not signed in yet */ });
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", tryLoad);
  } else tryLoad();
  var timer = setInterval(function () {
    if (built) { clearInterval(timer); return; }
    tryLoad();
  }, 3000);
})();
