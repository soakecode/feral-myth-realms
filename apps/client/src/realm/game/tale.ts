import { COARSE } from './input.js';

/** Words of Vorna: who speaks, what they say and what is remembered. Rules live in story.ts. */
export type Who = 'maren' | 'oria' | 'tello' | 'berta' | 'ysolde' | 'corvo' | 'hroald' | 'aldric' | 'ena' | 'lobo' | 'oso' | 'cuervo' | 'ciervo' | 'bestia' | /** Whoever of the island the hero is talking to. */ 'vecino';
type RGB = [number, number, number];
export interface Person { name: string; role: string; tone: string; pitch: number; about: string; parts?: string[]; /** Worn in battle and taken off to talk. */ helm?: string; tint?: RGB; scale?: number }
export const PEOPLE: Record<Exclude<Who, 'bestia' | 'vecino'>, Person> = {
  maren: { name: 'Maren', role: 'Barquera', tone: '#8fc7d6', pitch: 1.12, about: 'Contrabandista. Lleva nueve años intentando salir de Vorna y te ha sacado del agua.', parts: ['coat~'], tint: [0.088, 0.185, 0.21], scale: 0.97 },
  oria: { name: 'Oria', role: 'Herrera de Aliso', tone: '#f0a45e', pitch: 0.94, about: 'Forjó las primeras espadas de ceniza. Ahora encierra chispas de la Brasa en hueso y hierro.', parts: ['smith~'], tint: [0.085, 0.13, 0.08], scale: 1 },
  tello: { name: 'Tello', role: 'Aprendiz', tone: '#e6d27a', pitch: 1.42, about: 'Catorce años y mucha prisa. Su hermano lleva el uniforme de la Corona.', parts: ['tunic~'], tint: [0.45, 0.355, 0.17], scale: 0.85 },
  berta: { name: 'Berta', role: 'Guardesa del Ciervo', tone: '#9ad6a4', pitch: 0.86, about: 'Cuida el santuario a ciegas. Crió a la hija del rey.', parts: ['robe', 'staff'], tint: [0.3, 0.38, 0.3], scale: 0.95 },
  ysolde: { name: 'Ysolde', role: 'Capataz de la mina', tone: '#c9b3a0', pitch: 1.0, about: 'Bajó la cabeza para que los mineros comieran. Se sabe de memoria todas las raciones.', parts: ['coat'], helm: 'kettleHat', tint: [0.3, 0.17, 0.11], scale: 1.08 },
  corvo: { name: 'Corvo', role: 'Señor de Puerto Ámbar', tone: '#d58ad0', pitch: 0.9, about: 'Pirata. Cobra al rey, a los pescadores y a sí mismo.', parts: ['coat', 'cape'], helm: 'bearHood', tint: [0.16, 0.066, 0.155], scale: 1.1 },
  hroald: { name: 'Hroald', role: 'Capitán del Paso', tone: '#a9bfe6', pitch: 0.72, about: 'Juró un cargo. Le está costando servir al hombre que lo ocupa.', parts: ['guardian', 'cape'], helm: 'wolfHelm', tint: [0.1, 0.13, 0.2], scale: 1.14 },
  aldric: { name: 'Aldric', role: 'Rey de Ceniza', tone: '#e07a5f', pitch: 0.66, about: 'Fue un buen rey. Bajó a buscar a su hija y subió con otra cosa.', parts: ['guardian', 'cape'], tint: [0.05, 0.035, 0.045], scale: 1.2 },
  ena: { name: 'Ena', role: 'La que volvió', tone: '#ffe3b0', pitch: 1.5, about: 'Hija de Aldric y Voz del Ciervo. Murió con once años, en un invierno sin leña.', parts: ['dress~'], tint: [0.95, 0.8, 0.6], scale: 0.78 },
  lobo: { name: 'El Lobo', role: '', tone: '#8db6ff', pitch: 0.7, about: '' }, oso: { name: 'El Oso', role: '', tone: '#ff9170', pitch: 0.55, about: '' }, cuervo: { name: 'El Cuervo', role: '', tone: '#c3a2ff', pitch: 1.05, about: '' }, ciervo: { name: 'El Ciervo', role: '', tone: '#a6eab4', pitch: 0.82, about: '' },
};

export interface Pick { text: string; /** Remembered for later. */ set?: string; /** What is said back, before the scene goes on. */ then?: Line[] }
export interface Line { who: Who; text: string; pick?: Pick[]; /** Only said when this has happened. */ if?: string }
export const SCENES: Record<string, Line[]> = {
  maren: [
    { who: 'maren', text: 'Respiras. Lástima, ya había medido tus botas.', pick: [
      { text: '¿Dónde estoy?', then: [{ who: 'maren', text: 'En Vorna. Se entra muy fácil. Salir es otra cosa: yo llevo nueve años probando.' }] },
      { text: '¿Y mi barco?', then: [{ who: 'maren', text: 'Ahí lo tienes, en tres trozos. El mar de Vorna devuelve la madera y se queda lo demás.' }] }] },
    { who: 'bestia', text: 'Levántate. Esta tierra me debe una voz. Será la tuya.' },
    { who: 'maren', text: 'Se te acaba de ir la cara. ¿Has oído algo?', pick: [
      { text: 'Una voz.', then: [{ who: 'maren', text: 'Pues no se lo cuentes a nadie que lleve uniforme.' }] },
      { text: 'Nada.', then: [{ who: 'maren', text: 'Mientes fatal. Me viene bien saberlo.' }] }] },
    { who: 'maren', text: 'Toma, se llama Colmillo. Dentro lleva una chispa de un fuego que no debería andar suelto. Se apunta, se dispara y jamás se mira por la boca.' },
    { who: 'maren', text: 'Esos tres espantajos llevan toda la mañana mirándome mal. Enséñales modales.' },
  ],
  maren2: [
    { who: 'maren', text: 'Servirás. Sube por el camino hasta Aliso. Hoy es día de tributo, así que encontrarás a los del rey con las manos ocupadas.' },
    { who: 'maren', text: 'Pregunta por Oria, la herrera. Dile que la deuda de Maren queda pagada.', pick: [
      { text: '¿Qué deuda?', then: [{ who: 'maren', text: 'Una carta que llegó tarde. No es conversación para una playa.' }] },
      { text: 'Se lo diré.', then: [{ who: 'maren', text: 'Y no le digas que tardé.' }] }] },
    { who: 'maren', text: 'Si te cansas de andar, silba. Hay un caballo suelto que odia a todo el mundo por igual.' },
  ],
  oria: [
    { who: 'oria', text: 'Esa chispa que llevas la encerré yo. Maren dirá que con esto ha pagado. Maren siempre dice que ha pagado.' },
    { who: 'oria', text: 'Soy Oria. Las primeras espadas de ceniza del rey salieron de este yunque. Quedaron rectas y con buen filo. Es lo peor que he hecho.', pick: [
      { text: '¿Quién es el Rey de Ceniza?', then: [{ who: 'oria', text: 'Aldric. Un buen hombre, hasta que se le murió la niña. Bajó a buscarla debajo de la montaña y subió con otra cosa. Desde entonces aquí no se entierra a nadie. Los muertos hacen guardia.' }] },
      { text: 'Necesito algo mejor que esto.', then: [{ who: 'oria', text: 'Todo el mundo necesita algo mejor. El hierro también, y ahí lo tienes, aguantando.' }] }] },
    { who: 'oria', text: 'Esto es la Garra. Tiraba de las redes en un barco, ahora tirará de ti. Muros, árboles, tejados, soldados. Agarra lo que mires.' },
    { who: 'oria', text: 'Y esto es Enjambre: escupe deprisa. Los de ceniza dejan esquirlas al caer. Tráemelas y te templo lo que lleves.' },
    { who: 'tello', text: '¿Puedo ir yo también? Sé disparar. Bueno, sé apuntar. ¿Puedo?' },
    { who: 'oria', text: 'Tú puedes ir a por clavos. La Corona vendrá a cobrarse lo de hoy y este pueblo no tiene ni una puerta que cerrar.' },
  ],
  berta: [
    { who: 'berta', text: 'No hace falta que pises tan flojo. Te oigo desde el recodo del camino.' },
    { who: 'berta', text: 'Me llamo Berta y cuidaba este santuario cuando había algo dentro. Los lobos eran del Ciervo. Al quedarse sin él, se quedaron en lobos.', pick: [
      { text: 'Oigo una voz.', then: [{ who: 'berta', text: 'Ya. Cuando te habla dejas de respirar un momento. Ena hacía lo mismo.' }] },
      { text: '¿Qué pasó aquí?', then: [{ who: 'berta', text: 'Aldric cerró los santuarios uno por uno. Era el precio que le pidieron. Empezó por este.' }] }] },
    { who: 'berta', text: 'Cuatro Bestias cuidaban Vorna y cuatro personas les prestaban la voz. Así dormía la Brasa, el fuego de abajo. Por el Ciervo hablaba la hija del rey. Tenía once años.' },
    { who: 'berta', text: 'Murió un invierno en que faltó leña. Su padre bajó con ella hasta la Brasa y se la pidió de vuelta. La Brasa guarda todo lo que quema y, si se lo piden, lo devuelve. Nunca lo devuelve bien.' },
    { who: 'berta', text: 'Junto al altar hay una grieta. Al otro lado está el Umbral, y allí tiene al Ciervo. Si aguantas dentro, saldrá contigo.', pick: [
      { text: 'Voy a entrar.', then: [{ who: 'berta', text: 'Corre por las paredes. Las de allí se dejan.' }] },
      { text: '¿Y si no aguanto?', then: [{ who: 'berta', text: 'Entonces lo oiré todo, y mañana tendré que pedírselo a alguien más. Prefiero que vuelvas.' }] }] },
  ],
  berta2: [
    { who: 'berta', text: 'Huele a hierba. Llevaba doce años sin oler la hierba.' },
    { who: 'ciervo', text: 'He visto a la niña. Sigue abajo. Lo que habla con su boca es la Brasa.' },
    { who: 'berta', text: 'Yo la crié. Le enseñé a trenzarse el pelo y a no llorar delante de su padre. Si eso de abajo lleva su voz puesta, quítasela.' },
    { who: 'berta', text: 'El Ciervo te ha dejado sus Alas. Mantén el salto y te llevarán. Y ahora déjale al rey sin madera y sin hierro: un castillo también pasa hambre.' },
  ],
  ysolde: [
    { who: 'ysolde', text: 'Basta. Son cuarenta y un mineros, dos turnos y media ración. Si me matas, mañana nadie sabrá a quién le toca comer.' },
    { who: 'ysolde', text: 'Obedecí porque lo otro era la ceniza. Ocho se negaron. Ahora hacen guardia en la bocamina y los saludo por su nombre cada mañana.', pick: [
      { text: 'Sigue al mando, pero para ellos.', set: 'ysolde_libre', then: [{ who: 'ysolde', text: 'Con ración entera sacaremos un tercio más de hierro. No es gratitud. Es la cuenta.' }] },
      { text: 'Que decidan los mineros.', set: 'ysolde_presa', then: [{ who: 'ysolde', text: 'Justo. Yo habría votado lo mismo. Las llaves del almacén son estas. Alguno querrá ir contigo.' }] }] },
    { who: 'ysolde', text: 'Llévate esto, iba para el castillo. Se llama Trueno. De lejos no asusta a nadie. De cerca no queda nadie a quien asustar.' },
  ],
  corvo: [
    { who: 'corvo', text: '¡Tregua! Tengo un brazo peor que hace un rato y un ron estupendo. Hablemos como personas que no se están matando.' },
    { who: 'corvo', text: 'Cobro al rey por traerle soldados. Cobro a los pescadores por traerle menos. Era un negocio precioso y me lo has pisado con las botas llenas de barro.', pick: [
      { text: 'Voy a quemar tus barcos.', set: 'corvo_quema', then: [{ who: 'corvo', text: 'Ah. Bueno. Eran feos.' }, { who: 'corvo', text: 'Sin ellos al rey no le llega nadie de fuera. Y yo tendré que empezar a caer bien. Qué pereza.' }] },
      { text: 'Tus barcos son míos.', set: 'corvo_barcos', then: [{ who: 'corvo', text: 'Me gusta cómo negocias. ¿Un tercio para mí? ¿Un cuarto? ¿La gorra?' }, { who: 'corvo', text: 'La gorra, entonces. Zarpan los martes y pagan los viernes.' }] }] },
    { who: 'corvo', text: 'Un consejo, y este no lo cobro: al otro lado del paso ya no beben, no cantan y no preguntan cuándo es la paga. Yo, a gente así, no le vendo nada.' },
  ],
  tello: [
    { who: 'tello', text: '¡Vienen! He contado tres columnas. O cuatro, pero una igual era polvo. ¡Traen tambor!' },
    { who: 'tello', text: 'Mi hermano va en la segunda. Le he gritado. No se ha girado.' },
    { who: 'oria', text: 'Ya no se giran, Tello. Eso es lo que les hace la ceniza.' },
    { who: 'oria', text: 'Es casi todo lo que les queda a este lado del paso. Lo que hayamos levantado es lo que nos va a sostener.' },
    { who: 'tello', text: '¿Y yo qué hago? Dime algo. Lo que sea.', pick: [
      { text: 'Quédate en la fragua.', set: 'tello_dentro', then: [{ who: 'tello', text: 'Vale. Vale. Atrancaré la puerta por fuera. No, por dentro. Por dentro.' }] },
      { text: 'Coge un arco y ponte detrás de mí.', set: 'tello_arco', then: [{ who: 'tello', text: '¿En serio? No te vas a arrepentir. Bueno, igual un poco al principio.' }] }] },
  ],
  noche: [
    { who: 'oria', text: 'Han dejado las espadas en el barro. Las conozco una por una. Esa de la muesca la hice el día que nació Tello.' },
    { who: 'oria', text: 'Hemos encontrado a su hermano. Respira. Sin la ceniza en la boca parece otro crío.' },
    { who: 'tello', text: '¡Me ha preguntado qué hay de cenar!' },
    { who: 'lobo', text: 'La manada ha dormido junta. Contad conmigo.' },
    { who: 'oria', text: 'Queda el paso, y lo guarda Hroald. Es el último soldado de verdad que tiene el rey. Trátalo como tal.' },
  ],
  hroald: [
    { who: 'hroald', text: 'Alto ahí. Sé quién eres. En el castillo no se habla de otra cosa, y en el castillo ya casi no se habla.' },
    { who: 'hroald', text: 'Juré guardar este paso. Se lo juré a la Corona, que es un cargo, y lo lleva puesto un hombre al que ya no conozco.' },
    { who: 'hroald', text: 'No puedo abrirte. Pero puedo perder. Gáname a solas y mi guardia se irá a casa conmigo.', pick: [
      { text: 'Acepto el duelo.', set: 'hroald_duelo', then: [{ who: 'hroald', text: 'Gracias. Prometo no ponértelo fácil.' }] },
      { text: 'No tengo tiempo para juramentos.', set: 'hroald_guerra', then: [{ who: 'hroald', text: 'Lo entiendo. Siento que tenga que ser así. ¡A formar!' }] }] },
  ],
  hroald2: [
    { who: 'hroald', text: 'Suficiente. Queda levantado el juramento. No sabía cuánto pesaba.' },
    { who: 'hroald', text: 'Toma mi Ojo. Ve lejos y no le tiembla el pulso. A mí ya me tiembla.' },
    { who: 'cuervo', text: 'Lo he visto todo desde arriba. Lo recordaré bien.' },
    { who: 'hroald', text: 'Cuando tengas al rey delante, verás a un padre. Que eso no te pare. Pero míralo.' },
  ],
  hroald3: [
    { who: 'hroald', text: 'Bien peleado. Habría preferido otra tarde, y otra manera.' },
    { who: 'hroald', text: 'Mi Ojo está cargado. Llévatelo. Y deja marchar a los que queden, que solo cumplían.' },
    { who: 'cuervo', text: 'Lo he visto todo desde arriba. Lo recordaré.' },
  ],
  aldric: [
    { who: 'aldric', text: 'Espera. No te lo pido por mí.' },
    { who: 'aldric', text: 'Tenía once años y las manos heladas. ¿Tú qué habrías hecho? No contestes. Todos contestan lo mismo, y ninguno la ha llevado en brazos.' },
    { who: 'aldric', text: 'Sé que no es mi hija. Lo supe la primera noche. Canta sus canciones con la letra cambiada.' },
    { who: 'aldric', if: 'casa', text: 'Tienes cara de saber algo. Dilo, que a mí ya nadie me cuenta nada.', pick: [
      { text: 'Ena mandó su leña a Aliso.', set: 'lena_dicha', then: [{ who: 'aldric', text: 'Diez haces. Me dijeron que se habían perdido por el camino.' }, { who: 'aldric', text: 'Doce años buscando a quién culpar. Y había sido ella, portándose bien.' }] },
      { text: 'No es nada.', set: 'lena_callada', then: [{ who: 'aldric', text: 'Mejor. Ya casi no me queda sitio.' }] }] },
    { who: 'aldric', text: 'Si bajas, la pierdo otra vez. Si la dejas, subirá a por todos. Llevo doce años sentado encima de esa puerta para no tener que elegir.', pick: [
      { text: 'Entonces elegiré yo.', then: [{ who: 'aldric', text: 'Hazlo deprisa. Y llámala Ena. Le gusta que la llamen.' }] },
      { text: 'Baja conmigo.', then: [{ who: 'aldric', text: 'No puedo. Si me levanto de aquí, sale. Es lo único que he hecho bien en doce años: pesar.' }] }] },
  ],
  final: [
    { who: 'ena', text: 'Hacía frío y luego ya no. Nadie me preguntó si quería volver.' },
    { who: 'ena', text: '¿Padre está arriba? No le digas que me has visto así. Dile que me estaba peinando.' },
    { who: 'ena', if: 'casa', text: '¿Llegó la leña? La mandé con Anselmo y le dije que no se lo contara a nadie.', pick: [
      { text: 'Llegó. Pasaron el invierno.', then: [{ who: 'ena', text: 'Entonces sirvió. Qué bien. Qué bien.' }] },
      { text: 'Hay una niña que se llama Nela.', then: [{ who: 'ena', text: 'No la conozco. ¿Tiene mantas?' }] }] },
    { who: 'ena', if: 'lena_dicha', text: 'Se lo has contado a padre. Ya no le oigo dar vueltas ahí arriba.' },
    { who: 'ena', if: 'lena_callada', text: 'Padre sigue dando vueltas. Cuando busca a quién echarle la culpa, anda así.' },
    { who: 'ciervo', text: 'Si prestas tu voz, el fuego se duerme. Seguiremos aquí, y algún día alguien te tendrá que relevar.' },
    { who: 'bestia', text: 'Si lo apagas, no quedará nada que guardar. Ni ceniza ni nosotros.' },
    { who: 'ena', text: 'Me da igual cuál. Pero hoy.', pick: [
      { text: 'Dormir la Brasa y prestar mi voz.', set: 'dormir', then: [{ who: 'ena', text: 'Cántale algo de vez en cuando. A mí me funcionaba.' }] },
      { text: 'Apagar la Brasa para siempre.', set: 'apagar', then: [{ who: 'bestia', text: 'Ha sido una buena voz. Gracias.' }] }] },
  ],
};

/** Small talk once the business is done, by how far the story has gone. */
export const CHAT: Partial<Record<Who, Array<[from: string, lines: Line[]]>>> = {
  maren: [
    ['aliso', [{ who: 'maren', text: 'El camino está por allí. Yo me quedo vigilando el agua, no vaya a escaparse.' }]],
    ['santuario', [{ who: 'maren', text: '¿Oria te ha dicho algo de mí? No me lo cuentes. ¿Bueno o malo? No me lo cuentes.' }]],
    ['tello', [{ who: 'maren', text: 'La carta era para un médico del continente. Crucé, esperé tres días y volví con ella sin abrir. Para entonces ya no hacía falta.' }]],
    ['libre', [{ who: 'maren', text: 'Ayer salí a remo. Pasé el cabo y no ocurrió nada. Me asusté y volví a cenar.' }]],
  ],
  oria: [
    ['obras', [{ who: 'oria', text: 'Los muros, juntos. Un hueco del ancho de una persona es una puerta, y no la vas a cerrar tú.' }]],
    ['santuario', [{ who: 'oria', text: 'El hierro se templa con golpes y con paciencia. Yo pongo los golpes.' }]],
    ['molino', [{ who: 'oria', text: 'Que no se te enfríe la mano. Enséñame lo que traes.' }]],
    ['paso', [{ who: 'oria', text: 'Cuando acabes con esto voy a hacer rejas de arado. Mil. Torcidas, si me apetece.' }]],
    ['libre', [{ who: 'oria', text: 'Hoy he hecho una reja de arado. Ha quedado recta. Qué se le va a hacer.' }]],
  ],
  tello: [
    ['obras', [{ who: 'tello', text: 'He traído los clavos. Había más, pero pesaban. ¿Has visto cómo suena Enjambre? ¿Me dejas? Vale, no.' }]],
    ['molino', [{ who: 'tello', text: 'Dicen que en el Umbral se puede correr por las paredes. Yo lo he probado aquí. Aquí no se puede.' }]],
    ['paso', [{ who: 'tello', text: 'Mi hermano duerme. Me siento al lado y le cuento cosas, por si se le ha olvidado alguna.' }]],
    ['libre', [{ who: 'tello', text: 'Mi hermano me está enseñando a disparar. Dice que apunto bien. ¡Te lo dije!' }]],
  ],
  berta: [
    ['grieta', [{ who: 'berta', text: 'La grieta está junto al altar. Si notas calor en la cara, vas bien.' }]],
    ['molino', [{ who: 'berta', text: 'Esta mañana ha venido una cierva a olerme las manos. Le he pedido perdón por el retraso.' }]],
    ['trono', [{ who: 'berta', text: 'Si te da tiempo, dile que la trenza se deshace desde abajo. Ella lo entenderá.' }]],
    ['libre', [{ who: 'berta', text: 'Se ha callado la niña. Escucho y no hay nadie. Siéntate un momento conmigo.' }]],
  ],
  ysolde: [['puerto', [{ who: 'ysolde', text: 'Cuarenta y un mineros, ración entera. He tenido que aprender a contar hacia arriba.' }]]],
  corvo: [['tello', [{ who: 'corvo', text: 'Caer bien es agotador. Hoy he ayudado a una señora con un cubo. ¿Cuándo se cobra eso?' }]]],
};

/** Said in passing, without stopping the game. */
export const WHISPER = {
  llega: ['bestia', 'Hay sangre mía en esta isla. Búscala.'], brann: ['bestia', 'El que contaba monedas ya no cuenta.'], asalto: ['bestia', 'Han venido a por miedo. Que se lleven otra cosa.'], ciervo: ['ciervo', 'Vuelve la primavera. Vuelvo yo.'], coloso: ['oso', 'Guardaba mi puerta. Nadie le dijo que el dueño era otro. Quédate con mi rugido.'], molino: ['ciervo', 'El bosque ha contado cada árbol.'],
  columna1: ['oria', '¡La primera, por el camino!'], columna2: ['tello', '¡La segunda! ¡Viene mi hermano! ¡No le deis en la cara!'], columna3: ['oria', 'La última. Que no pase ni el tambor.'], puerta: ['cuervo', 'Doce años cerrada. Se le han olvidado las bisagras.'], umbral: ['ciervo', 'Aquí el suelo es un recuerdo. No te fíes de él.'], abajo: ['ena', '¿Quién anda ahí? No hagas ruido, que está durmiendo.'],
} satisfies Record<string, [Who, string]>;

export interface Act { act: string; title: string; text: string }
export const ACTS: Act[] = [
  { act: 'Prólogo', title: 'La marea', text: 'Hace nueve años que nadie sale de Vorna. Esta noche, un barco ha encontrado la manera de entrar.' },
  { act: 'Acto I', title: 'Las voces', text: 'Aliso respira por primera vez en mucho tiempo. En el bosque, una mujer ciega lleva todo el día esperando pasos.' },
  { act: 'Acto II', title: 'Hierro y sal', text: 'Un castillo come madera, hierro y barcos. El aserradero, la mina y Puerto Ámbar siguen llenándole el plato.' },
  { act: 'Acto III', title: 'El juramento', text: 'La Corona ha dejado de mandar recaudadores. Lo que baja por el camino ya no viene a cobrar.' },
  { act: 'Acto IV', title: 'Corona de Ceniza', text: 'Detrás de la puerta hay un hombre sentado. Lleva doce años sin levantarse de la silla.' },
  { act: 'Epílogo', title: 'La Brasa', text: 'Ciento doce escalones por debajo del trono, algo canta una canción con la letra cambiada.' },
];
export const ENDINGS: Record<'dormir' | 'apagar', Act> = {
  dormir: { act: 'La Brasa duerme', title: 'La nueva Voz', text: 'En primavera los ciervos bajan hasta las casas. A veces te callas a mitad de una frase, y en Aliso ya saben esperar.' },
  apagar: { act: 'La Brasa se apaga', title: 'La isla a solas', text: 'La ceniza se les cae a los soldados como barro seco. En Aliso discuten a gritos por una linde. Berta dice que así suena la paz.' },
};
/** What becomes of Aldric, if he was told about the firewood. */
export const WOODCUTTER = 'Al alba aparecen haces de leña en las puertas de quien no puede cortarla. Aldric no llama nunca.';
/** What the journal and the corner of the screen say of each step. */
export interface StepText { act: number; title: string; hint: string; note: string }
export const STEPS = {
  maren: { act: 0, title: 'Habla con la barquera', hint: 'Está junto a la hoguera de la playa', note: 'Una barquera me ha sacado del agua.' },
  dianas: { act: 0, title: 'Tumba los tres espantajos', hint: COARSE ? 'Toca la mira para apuntar' : 'Apunta con el botón derecho', note: 'Maren me ha dado a Colmillo y tres espantajos para estrenarlo.' },
  maren2: { act: 0, title: 'Vuelve con Maren', hint: 'Sigue en la playa', note: 'He aprendido a apuntar a la cabeza.' },
  aliso: { act: 0, title: 'Libera Aliso', hint: 'Sigue el camino tierra adentro', note: 'Brann el Recaudador cobraba el tributo de Aliso. Ya no.' },
  oria: { act: 1, title: 'Habla con Oria', hint: 'La herrera está en la plaza de Aliso', note: 'Oria me ha dado la Garra y Enjambre. No duerme bien.' },
  obras: { act: 1, title: 'Levanta tres defensas en Aliso', hint: COARSE ? 'Toca la casa para construir' : 'Pulsa Z para construir', note: 'Hemos cerrado el pueblo con lo que había.' },
  asalto: { act: 1, title: 'Rechaza el asalto a Aliso', hint: 'Vienen por el camino', note: 'La Corona ha venido a cobrar y se ha ido sin nada.' },
  santuario: { act: 1, title: 'Limpia el Santuario del Ciervo', hint: 'Una manada ha hecho allí su guarida', note: 'Los lobos del santuario se quedaron sin dueño.' },
  berta: { act: 1, title: 'Habla con la guardesa', hint: 'Está junto al altar', note: 'Berta crió a la hija del rey. Me ha contado lo que hay debajo de la montaña.' },
  grieta: { act: 1, title: 'Entra en la grieta', hint: 'Se abre junto al altar', note: 'He estado en el Umbral. El Ciervo ha salido conmigo.' },
  berta2: { act: 1, title: 'Vuelve con Berta', hint: 'Te espera junto al altar', note: 'Las Alas del Ciervo me sostienen en el aire.' },
  molino: { act: 2, title: 'Toma el aserradero', hint: 'De allí sale la madera del castillo', note: 'El aserradero ya no trabaja para la Corona.' },
  mina: { act: 2, title: 'Toma la mina de hierro', hint: 'Ysolde Manoférrea manda en ella', note: 'Ysolde lo tenía todo contado menos esto.' },
  puerto: { act: 2, title: 'Libera Puerto Ámbar', hint: 'Cruza el puente de piedra', note: 'Corvo Marea Negra ha cambiado de clientes.' },
  coloso: { act: 2, title: 'Vence al Coloso', hint: 'Duerme en el círculo de piedras', note: 'El Coloso guardaba la puerta del Oso. Descansa.' },
  tello: { act: 3, title: 'Vuelve a Aliso', hint: 'Tello te busca', note: 'Tello ha visto bajar tres columnas.' },
  columnas: { act: 3, title: 'Defiende Aliso', hint: 'Tres columnas de la Corona', note: 'Tres columnas llegaron a Aliso. Ninguna pasó de la plaza.' },
  noche: { act: 3, title: 'Habla con Oria', hint: 'Está en la plaza', note: 'El hermano de Tello ha vuelto a tener hambre.' },
  hroald: { act: 3, title: 'Ve al Paso del Cuervo', hint: 'Su capitán te espera en el camino', note: 'Hroald guarda el paso. No parece contento de hacerlo.' },
  paso: { act: 3, title: 'Abre el Paso del Cuervo', hint: 'Es el único camino al castillo', note: 'El camino al castillo está abierto.' },
  puerta: { act: 4, title: 'Rompe la puerta de Corona de Ceniza', hint: 'Tus focos y tus tropas la dañan', note: 'La puerta ha caído.' },
  aldric: { act: 4, title: 'Derrota a Aldric', hint: 'Te espera ante la torre del homenaje', note: 'Aldric no pidió clemencia. Pidió que no bajara.' },
  trono: { act: 5, title: 'Baja a la Brasa', hint: 'La grieta está a los pies de la torre', note: 'He bajado los ciento doce escalones.' },
  libre: { act: 5, title: '', hint: '', note: 'Vorna sigue aquí. Yo también.' },
} satisfies Record<string, StepText>;
export type StepId = keyof typeof STEPS;
export const ORDER = Object.keys(STEPS) as StepId[];

export const VOICES: Array<{ id: 'lobo' | 'oso' | 'cuervo' | 'ciervo'; name: string; text: string }> = [
  { id: 'lobo', name: 'El Lobo', text: 'Guarda la lealtad. Tus tropas golpean más fuerte a tu lado.' }, { id: 'oso', name: 'El Oso', text: 'Guarda la fuerza. Aguantas más golpes antes de caer.' }, { id: 'cuervo', name: 'El Cuervo', text: 'Guarda la memoria. Aciertas más golpes críticos.' }, { id: 'ciervo', name: 'El Ciervo', text: 'Guarda la vida que vuelve. Te sostiene en el aire.' },
];

export interface Echo { title: string; text: string; place: string; zone: string }
export const ECHOES: Echo[] = [
  { zone: 'landing', place: 'Playa del Desembarco', title: 'La carta', text: 'Maren llevaba una carta al continente. Pedía un médico. Volvió con la carta sin abrir.' },
  { zone: 'aliso', place: 'Un tejado de Aliso', title: 'El tributo', text: 'Aquel año el rey devolvió la mitad del grano. Trajo el carro él mismo. Un niño de meses, Tello, le vomitó en la capa.' },
  { zone: 'shrine', place: 'Santuario del Ciervo', title: 'La trenza', text: 'Ena no se estaba quieta. Berta le prometió un cuento por cada vuelta de trenza. Llegaron hasta la cintura.' },
  { zone: 'mill', place: 'Aserradero del Norte Viejo', title: 'La leña', text: 'Nevó en octubre. La última carga subió al castillo. Ena pidió que mandaran su parte a Aliso, y nadie se lo dijo a su padre.' },
  { zone: 'mine', place: 'Mina de Hierro', title: 'La primera espada', text: 'Oria le dijo que el hierro no quería. Aldric le puso la mano en el hombro. «Yo tampoco, Oria».' },
  { zone: 'bridge', place: 'Puente de piedra', title: 'El canto', text: 'Cruzaba el puente cantando y en Aliso dejaban de martillar para oírla. La canción iba de un ciervo que aprendía a esperar.' },
  { zone: 'circle', place: 'Círculo del Coloso', title: 'Piedra', text: 'La niña le puso nombre al Coloso. Lo llamaba Piedra. Una vez, dicen, se giró.' },
  { zone: 'port', place: 'Puerto Ámbar', title: 'El pasaje', text: 'Corvo cobró el doble por cruzar aquella noche de temporal. Lo cuenta como un buen negocio. Nunca dice que la pasajera era Maren.' },
  { zone: 'watch', place: 'Paso del Cuervo', title: 'El panecillo', text: '«No te he visto», le dijo Hroald, y la dejó pasar con la cesta. Al quitarse el casco encontró dentro un panecillo.' },
  { zone: 'peak', place: 'La cima más alta', title: 'El Pacto', text: 'Cuatro huellas en la roca: lobo, oso, cuervo y ciervo. En medio, la de una mano pequeña, puesta allí para probar.' },
  { zone: 'castle', place: 'Una torre del castillo', title: 'Once velas', text: 'Once velas. Aldric sopló las que ella no pudo.' },
  { zone: 'keep', place: 'La torre del homenaje', title: 'La primera noche', text: '«Padre, tengo frío», dijo la voz. Aldric encendió la chimenea. Luego la otra. Luego el castillo.' },
];
