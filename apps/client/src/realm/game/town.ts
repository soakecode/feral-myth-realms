import type { Cost } from './defs.js';
import type { Line, StepId } from './tale.js';
import type { Thing } from '../world/rooms.js';

/** The people of Vorna who have no part in the great story, what they ask for, and what is written indoors. Rules live in errands.ts. */
export interface Word { t: string; /** Only from this step on, or up to it. */ from?: StepId; to?: StepId; /** Something that must have happened, or must not. */ if?: string; no?: string; sky?: 'night' | 'rain'; /** Only in houses of this kind. */ room?: string }
export interface Soul { name: string; role: string; /** Row of the wardrobe. */ look: number; kid?: boolean; /** Has business of their own: never hired away. */ stays?: boolean; says: Array<string | Word> }
const w = (t: string, o: Omit<Word, 't'>): Word => ({ t, ...o });

export const SOULS: Record<string, Soul[]> = {
  aliso: [
    { name: 'Elvira', role: 'La más vieja de Aliso', look: 8, stays: true, says: ['Tengo ochenta y dos años. De setenta me acuerdo bien. De los otros, mejor no preguntes.', 'De niña vi al Ciervo beber del pozo. Entonces tampoco me creyó nadie.', w('Duermo mejor. Poco, que a mi edad es lo suyo, pero mejor.', { if: 'casa' }), w('Esta mañana había leña en mi puerta. Atada con cordel del castillo. He puesto dos tazas.', { if: 'lena_dicha', from: 'libre' })] },
    { name: 'Sancha', role: 'Tahonera', look: 1, stays: true, says: ['Aparté un pan para el recaudador durante seis años. Siempre el que se caía al suelo.', w('Harina hay. Lo que no hay es con qué calentarla.', { no: 'hornada' }), w('Coge pan cuando quieras. Está en la mesa, y la mesa no muerde.', { if: 'hornada' }), w('Hoy me han devuelto un pan por duro. Hacía años que nadie se quejaba.', { from: 'libre' })] },
    { name: 'Lope', role: 'Escribano del concejo', look: 4, stays: true, says: ['Yo apunto. Lo que luego se haga con lo apuntado es cosa de otros.', 'Treinta y cuatro casas, contando la cerrada. Yo siempre la cuento.', w('He copiado otra vez el acta de aquel diciembre. Sin tachar nada.', { if: 'casa' }), w('¿Se lo has dicho ya al rey? No me mires así. Pregunto para apuntarlo.', { if: 'casa_rey', to: 'aldric' }), w('Fui a escribir «lo hecho, hecho está» y se me secó la pluma. Será casualidad.', { if: 'casa_calla' }), w('Me han dicho que se lo contaste. He dejado el libro abierto por esa página.', { if: 'lena_dicha' })] },
    { name: 'Bras', role: 'Hijo de la tahonera', look: 0, kid: true, says: ['Si me dejas tocar la espada te enseño un escarabajo.', 'Yo de mayor quiero ser caballo.', '¿Los de ceniza duermen de pie? Yo lo he probado. Te caes.'] },
    { name: 'Mencía', role: 'Labradora', look: 3, stays: true, says: ['La cebada no sabe quién manda. Se siega igual.', 'La era la hizo mi abuelo. Los hoyos los hicieron los caballos de Brann.', w('Anoche no vino nadie a mirarnos. Dormí con la ventana abierta.', { if: 'lobos' })] },
    { name: 'Nuño', role: 'Carpintero', look: 0, says: ['La pierna me avisa de la lluvia. Falla una de cada tres, igual que el que me la curó.', 'He hecho once cunas y veintiséis cajas. Me gustaría ir igualando.', w('Una puerta se hace en una mañana. Acordarse de cerrarla lleva años.', { to: 'asalto' })] },
    { name: 'Teresa', role: 'Tabernera', look: 14, says: ['Aquí se fía hasta que se muere alguien. Entonces se fía más.', 'Se llama La Cuba Honda porque mi padre se cayó dentro. Salió contento.', w('Siéntate donde quieras menos en esa silla. Es de uno que volverá.', { sky: 'night', no: 'noche' })] },
    { name: 'Nela', role: 'Nieta de Elvira', look: 1, kid: true, stays: true, says: ['¿Es verdad que corres por las paredes? ¿Y por el techo?', 'Mi abuela dice que no te moleste. ¿Te molesto?', w('Tiene cinco patas. Las he vuelto a contar.', { if: 'cinco' })] },
    { name: 'Gonzalo', role: 'Ayudante de la fragua', look: 2, says: ['Oria me deja sujetar las tenazas. Algún día me dejará soltarlas.', 'Tello dice que va a ser arquero, soldado y herrero. Antes del viernes.', w('Hemos fundido dieciséis espadas de ceniza. Al calentarse se quejan. Será el aire.', { from: 'noche' })] },
    { name: 'Blasa', role: 'Curandera', look: 6, says: ['Si alguien te dice que ya no tiene frío, tráemelo corriendo.', 'Vendas limpias, agua hervida y que se callen. El resto de la medicina es conversación.', w('El hermano de Tello come por tres. La ceniza deja mucho sitio.', { from: 'hroald' })] },
    { name: 'Fermín', role: 'Pastor', look: 5, says: ['Me quedan ocho ovejas. Les he puesto nombre, para que cueste más quitármelas.', 'Por el bosque ve siempre por el camino. Si se acaba, vuelve por el camino.', w('Ha vuelto la hierba buena a la ladera. Las ovejas no preguntan por qué.', { if: 'ciervo' })] },
    { name: 'Luz', role: 'Hija de Mencía', look: 3, kid: true, says: ['En la casa cerrada no vive nadie. He llamado.', 'Berta dice que el Ciervo tiene frío en los pies. ¿Los ciervos tienen pies?', w('Mi madre ya me deja ir hasta el pozo. El pozo es enorme.', { from: 'berta2' })] },
    { name: 'Rodrigo', role: 'Almacenero', look: 7, says: ['El almacén estuvo lleno seis años, y nada era de nadie de aquí.', 'Peso en la balanza y miro a los ojos. La balanza se equivoca menos.', w('Sin madera y sin hierro, al rey pronto solo le quedará la corona.', { from: 'mina' })] },
  ],
  port: [
    { name: 'Inés', role: 'Remendona', look: 12, stays: true, says: ['Pongo dos platos. No es pena, es costumbre.', w('Mi marido escribió una vez. Tiene una letra horrible. La leo despacio, para que dure.', { to: 'trono' }), w('He bajado su silla al zaguán. Así, cuando vuelva, se sienta antes.', { if: 'mateo_verdad', to: 'trono' }), w('«No consta en ningún sitio». Qué bien mientes. Me ha hecho compañía.', { if: 'mateo_mentira', to: 'trono' }), w('Ha vuelto Mateo. No se acuerda de nada. Ha entrado y se ha sentado en su silla.', { from: 'libre' })] },
    { name: 'Evaristo', role: 'Aduanero', look: 7, stays: true, says: ['Nueve años sellando la salida de nadie. El sello está como nuevo.', w('Duermo mirando la pared donde estaba la saca. Es una pared estupenda.', { if: 'cartas' })] },
    { name: 'Cosme', role: 'Pescador', look: 15, stays: true, says: ['Salí cuarenta y dos veces. El mar me devolvió las cuarenta y dos. La siguiente fui a pie.', 'Las gaviotas mienten sobre el tiempo. Los viejos también, con más educación.', w('Tengo un nieto de once años. Se llama como yo, pobre.', { if: 'cartas.Cosme' })] },
    { name: 'Pío', role: 'Hijo del estibador', look: 2, kid: true, says: ['He pescado un zapato. Ahora espero el otro.', 'Cuento barcos. Hoy van cero. Ayer también, pero ayer conté mejor.'] },
    { name: 'Martina', role: 'Redera', look: 10, says: ['Una red es casi todo agujeros. Lo difícil es elegirlos.', 'Con Corvo remendaba banderas. Las redes se rompen más y lo agradecen más.'] },
    { name: 'Baltasar', role: 'Estibador', look: 9, says: ['He cargado cuarenta cajas que no pesaban nada. No pregunté. Eso sí pesaba.', 'Dicen que el mar te devuelve siempre. A mí que me devuelva las botas.'] },
    { name: 'Jacinta', role: 'Tabernera', look: 6, says: ['El ancla está seca porque no se mueve. Los clientes, por lo mismo.', 'Corvo tenía aquí mesa propia. La he puesto a cojear. Que la pida ahora.'] },
    { name: 'Carmela', role: 'Sobrina de Jacinta', look: 1, kid: true, says: ['¿Corvo se tiñe la barba? Yo vi la toalla. Era azul.', 'Si pones la oreja en la madera del muelle se oye el fondo.'] },
    { name: 'Damián', role: 'Carpintero de ribera', look: 11, says: ['Nueve años haciendo barcos que no van a ninguna parte. Cada vez me salen más bonitos.', w('Ardieron bien. Los calafateé yo. Da rabia y da orgullo.', { if: 'corvo_quema' }), w('Zarpan los martes. El martes pasado saludé y todo.', { if: 'corvo_barcos' })] },
    { name: 'Rosalía', role: 'Pescadera', look: 14, says: ['Fresco es de hoy. Barato es de ayer. De anteayer no hablo delante de los niños.', 'El bacalao del rey subía tres montañas desde aquí. Llegaba con corona y con olor.'] },
  ],
  landing: [
    { name: 'Quico', role: 'Raquero', look: 13, says: ['Vivo de lo que trae el mar. Últimamente trae gente.', 'Esa tabla es de tu barco. Esa otra también. Si las quieres, te hago precio.'] },
    { name: 'Aurora', role: 'Mariscadora', look: 10, says: ['Con marea baja hay almejas. Con marea alta hay que acordarse de dónde estaban.', 'Maren duerme con un ojo abierto. El otro lo tiene peor.'] },
    { name: 'Simón', role: 'Farero', look: 15, says: ['Yo llevaba el faro. Se cayó un martes. Subo igual cada tarde, hasta donde llega.', 'Desde aquí se ve el sitio donde los barcos dan la vuelta. Es agua, como la otra.'] },
  ],
  mill: [
    { name: 'Bruno', role: 'Leñador', look: 5, says: ['Al árbol se le pide perdón y luego se le da. El orden importa.', 'Aquel octubre la última carga subió al castillo. La corté yo. Era encina buena.'] },
    { name: 'Casilda', role: 'Leñadora', look: 14, says: ['La sierra canta siempre la misma nota. Cuando cante otra, aparta las manos.', w('Desde que volvió el Ciervo los tocones echan hojas. Habrá que cambiar de oficio.', { if: 'ciervo' })] },
    { name: 'Martín', role: 'Carretero', look: 0, says: ['El camino de la mina se sube callado y se baja rezando.', w('El carro de Anselmo sigue ahí detrás. Lo engraso en primavera. No sé para qué.', { to: 'trono' }), w('Ha venido Anselmo a por su carro. Estaba engrasado. Menos mal.', { from: 'libre' })] },
    { name: 'Ovidio', role: 'Afilador', look: 2, says: ['Un hacha roma cansa más que diez árboles. Un jefe romo, ni te cuento.', 'Afilo de oído. La vista la gasté mirando si venían.'] },
  ],
  mine: [
    { name: 'Olalla', role: 'Cocinera', look: 12, stays: true, says: ['Cuarenta y una raciones y un puchero. El milagro es el puchero.', w('He puesto ocho cucharas más en la mesa. No las toca nadie. Están bien ahí.', { if: 'ocho' })] },
    { name: 'Genaro', role: 'Picador', look: 9, says: ['Abajo todo el mundo habla bajito. No es miedo, es buena educación con la montaña.', 'El hierro huele antes de verse. Como la sopa de Olalla.'] },
    { name: 'Petra', role: 'Picadora', look: 3, says: ['Ysolde cuenta las lámparas al bajar y al subir. Nunca le he visto contar tan despacio.', 'La veta gorda está bajo la Galería vieja. Nadie quiere ser quien lo proponga.'] },
    { name: 'Isidro', role: 'Entibador', look: 0, says: ['Una viga avisa antes de romper. La gente, no tanto.', 'Duermo con la oreja en el suelo. Si la montaña se da la vuelta, quiero enterarme.'] },
    { name: 'Tomé', role: 'Herrero de la mina', look: 2, says: ['Treinta picos a la semana. De noche sueño que hago picos.', 'Dale recuerdos a Oria. Me enseñó a templar y a decir palabrotas.'] },
  ],
};
/** Whoever turns up when a house is left empty. */
export const NEWCOMERS: Soul[] = [['Ramiro', 0], ['Leonor', 1], ['Bermudo', 5], ['Dulce', 6], ['Gaspar', 9], ['Sabina', 10], ['Tristán', 13], ['Juana', 14]].map(([name, look]) => ({ name: name as string, look: look as number, role: 'Ha llegado hace poco', says: ['Vengo de las casas del norte. De las casas del norte ya no queda nada.', 'Aquí se oye a la gente reñir por la calle. Me he quedado por eso.'] }));

/** What anyone may say. */
export const COMMON: Word[] = [
  w('Métete bajo techo, que la lluvia no distingue.', { sky: 'rain' }), w('Buena para la cebada. Para mis botas, peor.', { sky: 'rain' }), w('Llueve como si lo regalaran.', { sky: 'rain' }),
  w('Yo ya me iba. Llevo una hora yéndome.', { sky: 'night' }), w('A estas horas solo andan los lobos y los enamorados.', { sky: 'night' }), w('Si oyes un cuerno, no preguntes. Corre y luego preguntas.', { sky: 'night', to: 'paso' }),
  w('Bebe despacio, que el barril es el mismo para todos.', { room: 'tavern' }), w('La segunda sabe mejor. La tercera ya no sabe.', { room: 'tavern' }), w('Aquí se habla alto o no se habla.', { room: 'tavern' }),
  w('Anoche dormí de un tirón. Me asusté al despertar.', { from: 'oria', to: 'asalto' }), w('Dicen que vienen por el camino. Siempre vienen por el camino.', { from: 'asalto', to: 'asalto' }), w('He escondido la vajilla. Son dos platos, pero son míos.', { from: 'columnas', to: 'columnas' }), w('Ha sonado el tambor. No me gusta la música de ahora.', { from: 'tello', to: 'columnas' }),
  w('En el castillo se ve humo. Antes se veía luz.', { from: 'noche', to: 'trono' }), w('Ayer discutí por una linde. Qué gusto.', { from: 'libre', if: 'apagar' }), w('A veces te quedas con la palabra en la boca. No pasa nada. Esperamos.', { from: 'libre', if: 'dormir' }), w('Ha vuelto un primo mío. Traía ceniza hasta en las orejas y mucha hambre.', { from: 'libre' }),
  { t: '¿Necesitas algo? Pregunto por preguntar, que tampoco hay.' }, { t: 'No me pidas que luche. Pídeme que cocine, y lucharás tú mejor.' }, { t: 'Con esas botas se oye que vienes desde la fuente.' }, w('Los de ceniza pasaban por aquí cada martes. Ahora el martes es un día suelto.', { from: 'santuario' }), w('Dicen que del bosque sale un ciervo por las noches. Yo dejo la verja abierta.', { if: 'ciervo' }),
];
/** Said to a stranger going through their shelves. */
export const PRYING = ['Coge, coge. Te lo has ganado.', 'Mira en el de abajo, que en ese no hay nada.', 'Si encuentras mi peine, es mío.', 'Lo que falte, ya lo echaré de menos.'];
/** Said by someone with a favour to ask when the hero walks by. */
export const CALLS = ['¿Tienes un momento?', 'Oye. Sí, tú.', 'Contigo quería hablar.'];

export interface Page { title: string; text: string }
/** What can be read in each house, in the order its books and papers lie. */
export const PAPERS: Record<string, Page[]> = {
  'Casa del concejo': [
    { title: 'Acta del concejo, 3 de noviembre', text: 'Nieva desde octubre. Quedan once haces de leña para treinta y cuatro casas. Se acuerda repartir por niños y por viejos.\n\nVota en contra el molinero, que no tiene ni lo uno ni lo otro.' },
    { title: 'Acta del concejo, 19 de noviembre', text: 'Han llegado diez haces del castillo, sin carta. El carretero no quiere decir de quién.\n\nSe acuerda quemarlos y no preguntar.' },
    { title: 'Acta del concejo, 2 de diciembre', text: 'Ha muerto la hija del rey. De frío, dicen.\n\nLo que sigue está tachado con tanta fuerza que ha roto el papel.' },
    { title: 'Tributo de Aliso', text: 'Trigo, cuarenta sacos. Lana, doce vellones. Perros, tres.\n\nAl margen, con otra letra: «El de Sancha muerde».' },
    { title: 'Padrón', text: 'Treinta y cuatro casas. Nueve nombres llevan una raya al lado. Al pie se explica la raya: «De guardia».' },
  ],
  'Casa de curas': [{ title: 'Cuaderno de Blasa', text: 'La ceniza entra por la boca. Primero dejan de tener hambre. Después, de tener frío. Lo último que pierden es el nombre.\n\nSentarlos junto al fuego. No dejarlos solos. Llamarlos a menudo.' }],
  'Almacén de Aliso': [{ title: 'Libro de entradas', text: '19 de noviembre. Diez haces de encina, buena y seca. Los trae Anselmo, carretero. De parte de nadie.\n\nHe vuelto a preguntar. De parte de nadie.' }],
  'Ermita del Ciervo': [{ title: 'Tablillas colgadas de un clavo', text: '«Por la pierna de Nuño».\n«Por que vuelva».\n«Por que no vuelva».\n\nLa más pequeña no pide nada. Lleva dibujado un ciervo con cinco patas.' }],
  'Casa de la viuda Inés': [{ title: 'Una carta atada con una cinta', text: '«Inés: aquí dan de comer y no hace falta saber nadar. Vuelvo en primavera. Guárdame la silla».\n\nLa fecha es de hace tres años. No hay más cartas.' }],
  Aduana: [
    { title: 'Registro de salidas', text: 'La última hoja es de hace nueve años. Debajo, alguien ha dibujado un barco por cada día, hasta que se le acabó el papel.' },
    { title: 'Libro mayor de Corvo', text: 'Al rey: cuarenta hombres, a tres monedas.\nA los pescadores: cuarenta hombres que no se llevó nadie, a cinco.\n\nSubrayado: «No sumar las dos columnas delante de testigos».' },
    { title: 'Correspondencia retenida', text: 'Ciento doce cartas en una saca, por orden de fecha. Tienen el franqueo pagado.' },
    { title: 'Lista de enganche', text: 'Firmaban en la mesa de la taberna. La mayoría puso una cruz.\n\nAl lado de cada cruz, con tinta más nueva, hay una palabra: «Ceniza».' },
    { title: 'Ordenanza de mareas', text: 'Ningún barco pasa del cabo. El mar los devuelve.\n\nA quien vuelva dos veces, multa.' },
  ],
  'Casa de la capataz': [
    { title: 'Cuaderno de raciones', text: 'Cuarenta y un nombres y una cifra al lado de cada uno. La de Ysolde es siempre la más pequeña.' },
    { title: 'Orden con sello real', text: '«Se necesitan ocho hombres para una guardia permanente. No hace falta que quieran».' },
    { title: 'Una carta sin acabar', text: '«Señor: los ocho que se negaron eran los mejores picadores que he tenido. Le escribo para»\n\nAhí se para. Debajo hay otras once, y se paran todas en el mismo sitio.' },
  ],
  'Galería vieja': [{ title: 'Nombres en la roca', text: 'Rui. Telmo. Beltrán. Aldonza. Gil. Froilán. Urraca. Nicasio.\n\nDebajo, a la altura de los ojos: «Aquí bajamos por nuestro propio pie».' }],
  'Torre del homenaje': [
    { title: 'Libro del mayordomo', text: 'Reparto de leña, octubre. Cocinas, treinta haces. Guardia, veinte. Cuarto de la niña, diez.\n\nLos diez están tachados. Al lado pone: «Enviados».' },
    { title: 'Carta de Aldric a Berta', text: '«Me dicen que la niña pregunta si el ciervo tiene frío. Dile que no. Dile lo que haga falta, pero que se abrigue».' },
    { title: 'Un dibujo', text: 'Un hombre con corona, una mujer con trenza, un ciervo, una niña y una piedra con brazos, cogidos de la mano.\n\nA la piedra le ha puesto zapatos.' },
    { title: 'Orden de guardia', text: '«Nadie baja. Nadie sube. Si la oís cantar, no contestéis».' },
    { title: 'Cuentas del castillo', text: 'El primer año hay gastos de pan, vino y velas. El cuarto, solo de velas.\n\nEl noveno no hay nada.' },
  ],
  Oratorio: [
    { title: 'Libro de horas', text: 'Los márgenes repiten la misma pregunta, con la misma letra, cada vez más pequeña: «¿Y si no es ella?».' },
    { title: 'Cancionero', text: 'Falta la última página. Quien la arrancó lo hizo con cuidado.\n\nEn el índice pone: «El ciervo que aprendió a esperar».' },
  ],
};
export const PLAIN: Page = { title: 'Cuentas y nombres', text: 'Sacos, jornales, deudas pequeñas. La letra de alguien que escribía deprisa y tenía frío en las manos.' };

/** One thing to do on the way: look into something, talk to someone, hand something over, thin a pack out or pray. */
export type Stage = { hint: string } & ({ k: 'look'; in: string; kind: Thing['k']; i: number; label: string; page: Page } | { k: 'tell'; who: string; lines: Line[] } | { k: 'give'; who: string; cost: Partial<Cost>; lines: Line[]; short: string } | { k: 'slay'; foe: string; n: number; zone: string; dx: number; dz: number });
export interface Errand { id: string; title: string; who: string; zone: string; from: StepId; ask: Line[]; yes: string; stages: Stage[]; /** What the journal keeps once it is over. */ note: string; pay: { gold?: number; shards?: number; xp?: number; item?: number; wood?: number }; /** Said on screen when it is done. */ thanks: string }
const v = (text: string, pick?: Line['pick']): Line => ({ who: 'vecino', text, pick });

export const ERRANDS: Errand[] = [
  {
    id: 'hornada', title: 'La hornada', who: 'Sancha', zone: 'aliso', from: 'obras', yes: 'Te traeré leña.',
    ask: [v('El horno lleva tres días frío. La Corona se llevó la leña y dejó la harina, que ya es mala idea.'), v('Con cuarenta cargas enciendo hoy y no lo apago en un año.')],
    stages: [{ k: 'give', who: 'Sancha', cost: { wood: 40 }, hint: 'Llévale 40 de madera a Sancha', short: 'Necesitas 40 de madera', lines: [v('Déjala ahí. Ahí no. Ahí.'), v('Dentro de una hora toda la calle va a oler a pan. Quédate y mírales la cara.')] }],
    note: 'El horno de Aliso no se apaga. Siempre hay pan en la tahona.', pay: { xp: 60, shards: 3 }, thanks: 'Siempre habrá pan en la tahona',
  },
  {
    id: 'lobos', title: 'Los perros de nadie', who: 'Mencía', zone: 'aliso', from: 'obras', yes: 'Iré a verlos.',
    ask: [v('Bajan del bosque, se sientan al borde de la era y miran la casa. No se llevan nada. Eso es lo que no me gusta.'), v('Berta dice que eran del Ciervo y que ya no saben de quién son. Mis hijos tampoco saben, y no muerden.')],
    stages: [{ k: 'slay', foe: 'wolf', n: 5, zone: 'aliso', dx: 96, dz: -62, hint: 'Acaba con la manada que ronda la era' }, { k: 'tell', who: 'Mencía', hint: 'Cuéntaselo a Mencía', lines: [v('¿Cinco? Yo contaba cuatro. Bueno, el quinto sería el listo.'), v('Toma. Era para el tributo, así que no lo echo de menos.')] }],
    note: 'La manada que miraba la casa de la era ya no mira.', pay: { gold: 60, item: 1, xp: 80 }, thanks: 'La era duerme tranquila',
  },
  {
    id: 'cinco', title: 'Cinco patas', who: 'Nela', zone: 'aliso', from: 'santuario', yes: 'Lo encontraré.',
    ask: [v('He perdido un ciervo de madera. Tiene cinco patas, porque se le rompió una y mi abuelo le puso dos, por si acaso.'), v('Me lo llevé a jugar donde los sacos. No se lo digas a Rodrigo.')],
    stages: [{ k: 'look', in: 'Almacén de Aliso', kind: 'search', i: 1, label: 'Mirar detrás de los sacos', hint: 'Busca detrás de los sacos del almacén', page: { title: 'Un ciervo de madera', text: 'Cabe en la palma. Está gastado por el lomo, de tanto llevarlo agarrado.\n\nTiene cinco patas.' } }, { k: 'tell', who: 'Nela', hint: 'Devuélveselo a Nela', lines: [v('¡Es él! Una, dos, tres, cuatro y cinco. Están todas.'), v('Mi abuelo dice que con cinco nunca se cae. Te presto a uno de los otros. Este no.')] }],
    note: 'El ciervo de Nela ha vuelto con todas sus patas.', pay: { shards: 4, xp: 60 }, thanks: 'Nela te guarda un secreto',
  },
  {
    id: 'casa', title: 'La casa cerrada', who: 'Elvira', zone: 'aliso', from: 'berta2', yes: 'Entraré a mirar.',
    ask: [v('Hay una casa en Aliso con la puerta cerrada y la chimenea entera. Aquí nadie te va a hablar de ella. Yo tampoco.'), v('Pero no tiene echada la llave. No la ha tenido nunca. Eso es lo que más vergüenza da.')],
    stages: [
      { k: 'look', in: 'Casa cerrada', kind: 'search', i: 0, label: 'Mirar en el arcón del carretero', hint: 'Entra en la casa cerrada de Aliso', page: { title: 'Albarán de Anselmo, carretero', text: '«Del castillo a Aliso, diez haces de encina. Los manda la niña Ena, que son los de su cuarto. Dice que con Berta y una manta le sobra.\n\nDice que no se lo cuente a su padre».' } },
      { k: 'look', in: 'Casa del concejo', kind: 'read', i: 2, label: 'Leer lo que está tachado', hint: 'Busca el acta de diciembre en la casa del concejo', page: { title: 'Acta del concejo, 2 de diciembre', text: 'A contraluz se lee:\n\n«Ha muerto la hija del rey. De frío. La leña era suya. Anselmo dice que alguien tiene que subir a contarlo. Se acuerda que no. Se acuerda no volver a nombrarlo».' } },
      { k: 'tell', who: 'Lope', hint: 'Pregunta a Lope, el escribano', lines: [v('Lo escribí yo. La tachadura también es mía. Apreté tanto que manché la mesa.'), v('Anselmo subió solo al castillo. No volvió. A la semana teníamos guardia nueva en el camino, y uno andaba igual que él.'), v('Le cerramos la casa para no verla. Llevamos doce años dando un rodeo.', [{ text: 'El rey tiene que saberlo.', set: 'casa_rey', then: [v('Pues díselo tú. A nosotros nos ha faltado el aire doce años.')] }, { text: 'Lo hecho, hecho está.', set: 'casa_calla', then: [v('Eso mismo escribí yo. No sirve de nada, ya te lo digo.')] }])] },
      { k: 'tell', who: 'Elvira', hint: 'Vuelve con Elvira', lines: [v('Ya lo sabes. Entonces puedo decirlo en voz alta, que nunca lo he hecho.'), v('Nos calentamos con la leña de la niña. Yo tenía a mi nieta de un mes en brazos y no pregunté de dónde venía.'), v('Nela cumple doce este invierno. Cuéntalas tú, si quieres. Yo las cuento todas las noches.')] },
    ],
    note: 'Ena mandó a Aliso la leña de su cuarto. El pueblo lo supo y calló.', pay: { shards: 10, xp: 220 }, thanks: 'Aliso ya puede nombrarlo',
  },
  {
    id: 'mateo', title: 'La silla de Mateo', who: 'Inés', zone: 'port', from: 'puerto', yes: 'Miraré en la Aduana.',
    ask: [v('Mi marido se enganchó hace tres años. Escribió que volvía en primavera. No puso cuál.'), v('En la Aduana apuntan a todo el que se llevan. A mí no me dejan mirar. Dicen que es por mi bien.')],
    stages: [
      { k: 'look', in: 'Aduana', kind: 'read', i: 3, label: 'Buscar a Mateo en la lista', hint: 'Busca la lista de enganche en la Aduana', page: { title: 'Lista de enganche', text: '«Mateo, redero, de Puerto Ámbar. Firma con su nombre. Pregunta si se puede llevar una silla».\n\nAl lado, con tinta más nueva: «Ceniza».' } },
      { k: 'tell', who: 'Inés', hint: 'Vuelve con Inés', lines: [v('No pongas esa cara. Dilo y ya está.', [{ text: 'Es soldado de ceniza.', set: 'mateo_verdad', then: [v('Entonces está de pie en alguna parte. Con lo que le dolía la espalda.'), v('La silla se queda. Si un día se le cae eso de encima, que tenga dónde sentarse.')] }, { text: 'No consta en ningún sitio.', set: 'mateo_mentira', then: [v('Mientes igual de mal que él. Se agradece.'), v('Seguiré poniendo dos platos. El otro me lo como yo.')] }])] },
    ],
    note: 'Mateo, el de Inés, está en la lista de los de ceniza. Preguntó si podía llevarse una silla.', pay: { gold: 40, shards: 5, xp: 140 }, thanks: 'Inés te ha remendado la capa',
  },
  {
    id: 'cartas', title: 'Ciento doce cartas', who: 'Evaristo', zone: 'port', from: 'puerto', yes: 'Yo las reparto.',
    ask: [v('Corvo me mandó guardar la correspondencia. Guardarla, no repartirla. Llevo nueve años durmiendo al lado de una saca.'), v('Casi todas son para gente que ya no está. Tres sí están. Tengo reuma. Y vergüenza, sobre todo vergüenza.')],
    stages: [
      { k: 'look', in: 'Aduana', kind: 'read', i: 2, label: 'Coger las tres cartas', hint: 'Coge las cartas en la Aduana', page: { title: 'Tres cartas', text: 'Una es para Cosme, pescador, con letra de mujer joven.\nOtra, para la herrera de Aliso, trae sello de comerciante.\nLa última solo pone: «A la barquera que esperó».' } },
      { k: 'tell', who: 'Cosme', hint: 'Lleva la primera carta a Cosme', lines: [v('Es de mi hija. Léela tú, que yo sin gafas solo leo el mar.'), v('Dice que tengo un nieto. Que ya anda. Que le han puesto Cosme.'), v('¿De cuándo es? Nueve años. Pues entonces ya corre.')] },
      { k: 'tell', who: 'oria', hint: 'Lleva la segunda carta a Oria', lines: [{ who: 'oria', text: 'Un pedido. Mil rejas de arado, a entregar en mayo.' }, { who: 'oria', text: 'De hace nueve años. Aquel mayo hice espadas.' }, { who: 'oria', text: 'Déjamela. La clavo encima del yunque, para acordarme de lo que debo.' }] },
      { k: 'tell', who: 'maren', hint: 'Lleva la última carta a Maren', lines: [{ who: 'maren', text: 'Letra de médico. No hay quien la entienda. Trae, que sí la entiendo.' }, { who: 'maren', text: '«Señora: mi criada me contó años después que una mujer había esperado tres días en la acera. Le extrañó que no llamara a la puerta».' }, { who: 'maren', text: '«Yo estaba dentro. Habría ido».' }, { who: 'maren', text: 'Era una casa muy grande. Yo llevaba las botas llenas de barro.', pick: [{ text: 'No podías saberlo.', then: [{ who: 'maren', text: 'Podía llamar. Eso podía.' }] }, { text: 'Lo siento.', then: [{ who: 'maren', text: 'Ya. Yo llevo doce años sintiéndolo sin saber qué era.' }] }] }, { who: 'maren', text: 'Anda, vete. Hoy hace mucho viento y se me meten cosas en los ojos.' }] },
      { k: 'tell', who: 'Evaristo', hint: 'Vuelve con Evaristo', lines: [v('¿Las han leído? ¿Y qué han dicho? No, no me lo cuentes.'), v('Mañana empiezo con las otras. Iré casa por casa, aunque no abra nadie. Llamaré a todas.')] },
    ],
    note: 'Tres cartas han llegado con nueve años de retraso. Maren no llamó a la puerta.', pay: { gold: 80, shards: 8, xp: 220 }, thanks: 'Evaristo reparte el correo',
  },
  {
    id: 'ocho', title: 'Los ocho', who: 'Olalla', zone: 'mine', from: 'puerto', yes: 'Bajaré a verlos.',
    ask: [v('Los que hacían guardia en la bocamina tenían nombre. Ocho. Ysolde los saludaba uno por uno.'), v('Cayeron el día que llegaste. No te lo digo por reñirte. Te lo digo porque alguien tendría que leerlos una vez más.')],
    stages: [
      { k: 'look', in: 'Galería vieja', kind: 'read', i: 0, label: 'Leer los nombres', hint: 'Los nombres están rascados en la Galería vieja', page: { title: 'Nombres en la roca', text: 'Rui. Telmo. Beltrán. Aldonza. Gil. Froilán. Urraca. Nicasio.\n\nDebajo, a la altura de los ojos: «Aquí bajamos por nuestro propio pie».' } },
      { k: 'look', in: 'Ermita del Ciervo', kind: 'pray', i: 0, label: 'Decir los ocho nombres', hint: 'Dilos en voz alta en la Ermita del Ciervo, en Aliso', page: { title: 'Ocho nombres', text: 'Los dices despacio, uno detrás de otro. En la ermita no hay nadie.\n\nAl llegar al octavo, la vela de la izquierda deja de temblar.' } },
      { k: 'tell', who: 'Olalla', hint: 'Vuelve con Olalla', lines: [v('Gil era zurdo. Aldonza cantaba fatal. Froilán debía dinero a todo el mundo.'), v('Eso no está en la roca. Te lo cuento a ti y así ya lo sabemos dos.')] },
    ],
    note: 'Rui, Telmo, Beltrán, Aldonza, Gil, Froilán, Urraca y Nicasio. Bajaron por su propio pie.', pay: { shards: 8, xp: 200 }, thanks: 'Los ocho tienen quien los nombre',
  },
];
