// Which letter every key gives, without and with Shift, in the same order for each language. Read from the keyboards Windows comes with.
const BOARDS = {
  en: ["English", "`1234567890-=qwertyuiop[]\\asdfghjkl;'zxcvbnm,./", "~!@#$%^&*()_+QWERTYUIOP{}|ASDFGHJKL:\"ZXCVBNM<>?"],
  de: ["German", "^1234567890ß´qwertzuiopü+#asdfghjklöäyxcvbnm,.-", "°!\"§$%&/()=?`QWERTZUIOPÜ*'ASDFGHJKLÖÄYXCVBNM;:_"],
  fr: ["French", "²&é\"'(-è_çà)=azertyuiop^$*qsdfghjklmùwxcvbn,;:!", " 1234567890°+AZERTYUIOP¨£µQSDFGHJKLM%WXCVBN?./§"],
  es: ["Spanish", "º1234567890'¡qwertyuiop`+çasdfghjklñ´zxcvbnm,.-", "ª!\"·$%&/()=?¿QWERTYUIOP^*ÇASDFGHJKLÑ¨ZXCVBNM;:_"],
  pt: ["Portuguese", "\\1234567890'«qwertyuiop+´~asdfghjklçºzxcvbnm,.-", "|!\"#$%&/()=?»QWERTYUIOP*`^ASDFGHJKLÇªZXCVBNM;:_"],
  it: ["Italian", "\\1234567890'ìqwertyuiopè+ùasdfghjklòàzxcvbnm,.-", "|!\"£$%&/()=?^QWERTYUIOPé*§ASDFGHJKLç°ZXCVBNM;:_"],
  nl: ["Dutch", "@1234567890/°qwertyuiop¨*<asdfghjkl+´zxcvbnm,.-", "§!\"#$%&_()'?~QWERTYUIOP^|>ASDFGHJKL±`ZXCVBNM;:="],
  pl: ["Polish", "˛1234567890+'qwertzuiopżśóasdfghjklłąyxcvbnm,.-", "·!\"#¤%&/()=?*QWERTZUIOPńćźASDFGHJKLŁęYXCVBNM;:_"],
  cs: ["Czech", ";+ěščřžýáíé=´qwertzuiopú)¨asdfghjklů§yxcvbnm,.-", "°1234567890%ˇQWERTZUIOP/('ASDFGHJKL\"!YXCVBNM?:_"],
  sk: ["Slovak", ";+ľščťžýáíé=´qwertzuiopúäňasdfghjklô§yxcvbnm,.-", "°1234567890%ˇQWERTZUIOP/()ASDFGHJKL\"!YXCVBNM?:_"],
  hu: ["Hungarian", "0123456789öüóqwertzuiopőúűasdfghjkléáyxcvbnm,.-", "§'\"+!%/=()ÖÜÓQWERTZUIOPŐÚŰASDFGHJKLÉÁYXCVBNM?:_"],
  ro: ["Romanian", "`1234567890-=qwertyuiop[]\\asdfghjkl;'zxcvbnm,./", "~!@#$%^&*()_+QWERTYUIOP{}|ASDFGHJKL:\"ZXCVBNM<>?"],
  hr: ["Croatian", "¸1234567890'+qwertzuiopšđžasdfghjklčćyxcvbnm,.-", "¨!\"#$%&/()=?*QWERTZUIOPŠĐŽASDFGHJKLČĆYXCVBNM;:_"],
  tr: ["Turkish", "\"1234567890*-qwertyuıopğü,asdfghjklşizxcvbnmöç.", "é!'^+%&/()=?_QWERTYUIOPĞÜ;ASDFGHJKLŞİZXCVBNMÖÇ:"],
  sv: ["Swedish", "§1234567890+´qwertyuiopå¨'asdfghjklöäzxcvbnm,.-", "½!\"#¤%&/()=?`QWERTYUIOPÅ^*ASDFGHJKLÖÄZXCVBNM;:_"],
  da: ["Danish", "½1234567890+´qwertyuiopå¨'asdfghjklæøzxcvbnm,.-", "§!\"#¤%&/()=?`QWERTYUIOPÅ^*ASDFGHJKLÆØZXCVBNM;:_"],
  no: ["Norwegian", "|1234567890+\\qwertyuiopå¨'asdfghjkløæzxcvbnm,.-", "§!\"#¤%&/()=?`QWERTYUIOPÅ^*ASDFGHJKLØÆZXCVBNM;:_"],
  fi: ["Finnish", "§1234567890+´qwertyuiopå¨'asdfghjklöäzxcvbnm,.-", "½!\"#¤%&/()=?`QWERTYUIOPÅ^*ASDFGHJKLÖÄZXCVBNM;:_"],
  ru: ["Russian", "ё1234567890-=йцукенгшщзхъ\\фывапролджэячсмитьбю.", "Ё!\"№;%:?*()_+ЙЦУКЕНГШЩЗХЪ/ФЫВАПРОЛДЖЭЯЧСМИТЬБЮ,"],
  uk: ["Ukrainian", "'1234567890-=йцукенгшщзхї\\фівапролджєячсмитьбю.", "₴!\"№;%:?*()_+ЙЦУКЕНГШЩЗХЇ/ФІВАПРОЛДЖЄЯЧСМИТЬБЮ,"],
  be: ["Belarusian", "ё1234567890-=йцукенгшўзх'\\фывапролджэячсмітьбю.", "Ё!\"№;%:?*()_+ЙЦУКЕНГШЎЗХ'/ФЫВАПРОЛДЖЭЯЧСМІТЬБЮ,"],
  bg: ["Bulgarian", "ч1234567890-=явертъуиопшщюасдфгхйкл;'зьцжбнм,./", "Ч!@№$%€§*()_+ЯВЕРТЪУИОПШЩЮАСДФГХЙКЛ:\"ЗѝЦЖБНМ<>?"],
  sr: ["Serbian", "`1234567890'+љњертзуиопшђжасдфгхјклчћѕџцвбнм,.-", "~!\"#$%&/()=?*ЉЊЕРТЗУИОПШЂЖАСДФГХЈКЛЧЋЅЏЦВБНМ;:_"],
  mk: ["Macedonian", "ѝ1234567890-=љњертѕуиопшѓжасдфгхјклчќзџцвбнм,./", "Ѝ!„“'%‚‘*()-+ЉЊЕРТЅУИОПШЃЖАСДФГХЈКЛЧЌЗЏЦВБНМ;:?"],
  el: ["Greek", "`1234567890-=;ςερτυθιοπ[]\\ασδφγηξκλ΄'ζχψωβνμ,./", "~!@#$%^&*()_+:΅ΕΡΤΥΘΙΟΠ{}|ΑΣΔΦΓΗΞΚΛ¨\"ΖΧΨΩΒΝΜ<>?"],
  he: ["Hebrew", ";1234567890-=/'קראטוןםפ][\\שדגכעיחלךף,זסבהנמצתץ.", "~!@#$%^&*)(_+QWERTYUIOP}{|ASDFGHJKL:\"ZXCVBNM><?"],
  ar: ["Arabic", "ذ1234567890-=ضصثقفغعهخحجد\\شسيبلاتنمكطئءؤر ىةوزظ", "ّ!@#$%^&*)(_+ًٌَُ إ‘÷×؛<>|ٍِ][ أـ،/:\"~ْ}{ آ’,.؟"],
  fa: ["Persian", "÷1234567890-=ضصثقفغعهخحجچپشسیبلاتنمکگظطزرذدئو./", "×!@#$%^&*)(_+ًٌٍ ،؛,][\\}{|َُِّۀآـ«»:\"ةيژؤإأء<>؟"],
  ur: ["Urdu", "`1234567890-=طصھدٹپتبجح][\\مورنلہاکی؛'قفےسشغع،۔/", "~!@#$٪^ۖ٭)(_+ظضذڈثّۃـچخ}{|ژزڑںۂءآگي:\"‍‌ۓ‎ؤئ‏><؟"],
  hi: ["Hindi", " 1234567890-ृौैाीूबहगदजड़ॉोे्िुपरकतचट ंमनवलस,.य", " ऍॅ      ()ःऋऔऐआईऊभङघधझढञऑओएअइउफऱखथछठ ँण  ळशष।य़"],
  bn: ["Bengali", " ১২৩৪৫৬৭৮৯০-ৃৌৈাীূবহগদজড় োে্িুপরকতচট ংমনবলস,.য়", " !@      ()ঃঋঔঐআঈঊভঙঘধঝঢঞ ওএঅইউফ খথছঠ ঁণ   শষ য"],
  ta: ["Tamil", "ொ1234567890- ௌைாீூபஹகதஜடஞ ோே்ிுபரகதசடெ மநவலஸ,.ய", "ஒ         ௰ஃ ஔஐஆஈஊபஙகதசடஞ ஓஏஅஇஉபறகதசடஎௐணனழளஶஷ ய"],
  th: ["Thai", "_ๅ/-ภถุึคตจขชๆไำพะัีรนยบลฃฟหกดเ้่าสวงผปแอิืทมใฝ", "%+๑๒๓๔ู฿๕๖๗๘๙๐\"ฎฑธํ๊ณฯญฐ,ฅฤฆฏโฌ็๋ษศซ.()ฉฮฺ์?ฒฬฦ"],
  hy: ["Armenian", "՝էթփձջւևրչճ-ժքոեռտըւիօպխծշասդֆգհյկլ;՛զղցվբնմ,․/", "՜ԷԹՓՁՋՒևՐՉՃ—ԺՔՈԵՌՏԸՒԻՕՊԽԾՇԱՍԴՖԳՀՅԿԼ։\"ԶՂՑՎԲՆՄ<>՞"],
  ka: ["Georgian", "„1234567890-=ქწერტყუიოპ[]~ასდფგჰჯკლ;'ზხცვბნმ,./", "“!@#$%^&*()_+ ჭ ღთ     {}| შ    ჟ ₾:\"ძ ჩ  N <>?"],
  kk: ["Kazakh", "(\"әіңғ,.үұқөһйцукенгшщзхъ\\фывапролджэячсмитьбю№", ")!ӘІҢҒ;:ҮҰҚӨҺЙЦУКЕНГШЩЗХЪ/ФЫВАПРОЛДЖЭЯЧСМИТЬБЮ?"],
};
// Turns text typed with one of two keyboards into what the other would have given.
function otherBoard(text, one, two) {
  const A = BOARDS[one], B = BOARDS[two], has = (X, c) => c !== ' ' && (X[1].includes(c) || X[2].includes(c)), from = (X, Y) => [...text].filter((c) => /\p{L}|\p{M}/u.test(c) && has(X, c) && !has(Y, c)).length, [X, Y] = from(B, A) > from(A, B) ? [B, A] : [A, B];
  return [...text].map((c) => { if (c === ' ') return c; for (const i of [1, 2]) { const at = X[i].indexOf(c); if (at >= 0) { const r = Y[i][at]; return r === ' ' || (i === 2 && /[A-Z]/.test(r) && !/[A-Z]/.test(c) ) ? c : r; } } return c; }).join('');
}
