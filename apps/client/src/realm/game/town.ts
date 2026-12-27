import type { Cost } from './defs.js';
import type { Cue, Line, StepId } from './tale.js';
import type { Thing } from '../world/rooms.js';

/** The people of Vorna who have no part in the great story, what they ask for, and what is written indoors. Rules live in errands.ts. */
export interface Word { t: string; /** Only from this step on, or up to it. */ from?: StepId; to?: StepId; /** Something that must have happened, or must not. */ if?: string; no?: string; sky?: 'night' | 'rain'; /** Only in houses of this kind. */ room?: string }
export interface Soul { name: string; role: string; /** Row of the wardrobe. */ look: number; kid?: boolean; /** Has business of their own: never hired away. */ stays?: boolean; says: Array<string | Word> }
const w = (t: string, o: Omit<Word, 't'>): Word => ({ t, ...o });

export const SOULS: Record<string, Soul[]> = {
  aliso: [
    { name: 'Elvira', role: 'La más vieja de Aliso', look: 8, stays: true, says: ['Tengo ochenta y dos años y he visto cinco inviernos malos de verdad. El peor fue el de hace doce.', 'De niña vi al Ciervo bebiendo del pozo. Se lo conté a mi madre y me mandó a la cama.', w('Desde que te lo conté duermo mejor. Había que decirlo en voz alta.', { if: 'casa' }), w('Esta mañana tenía leña en la puerta. Creo que sé quién la ha dejado. Le he puesto un caldo en la ventana.', { if: 'lena_dicha', from: 'libre' })] },
    { name: 'Sancha', role: 'Tahonera', look: 1, stays: true, says: ['Seis años dándole pan al recaudador. Siempre le ponía el que se me había caído al suelo, eso sí.', w('Harina tengo, pero sin leña no puedo encender el horno. Así no hay quien haga pan.', { no: 'hornada' }), w('Coge pan cuando quieras, que para eso trajiste la leña. Está ahí, en la mesa.', { if: 'hornada' }), w('Hoy me han devuelto un pan porque estaba duro. ¡Se han quejado! No sabes la alegría que me ha dado.', { from: 'libre' })] },
    { name: 'Lope', role: 'Escribano del concejo', look: 4, stays: true, says: ['Yo apunto todo lo que se decide en el concejo. Si quieres leerlo, los libros están en la casa grande de la plaza.', 'En Aliso hay treinta y cuatro casas. Una lleva doce años cerrada, y nadie quiere hablar de ella.', w('He vuelto a copiar el acta de aquel diciembre, esta vez sin tachar nada. Ya era hora.', { if: 'casa' }), w('¿Has podido hablar con el rey? Cuando lo veas, dile que lo sentimos. Todos.', { if: 'casa_rey', to: 'aldric' }), w('Entiendo que no quieras contarlo. Yo tampoco quise, y mira: doce años durmiendo mal.', { if: 'casa_calla' }), w('Me han dicho que se lo contaste al rey. Gracias. A nosotros nos faltó valor.', { if: 'lena_dicha' })] },
    { name: 'Bras', role: 'Hijo de la tahonera', look: 0, kid: true, says: ['¿Me dejas ver lo que llevas? Yo a cambio te enseño un escarabajo enorme.', 'De mayor quiero ser caballo. Mi madre dice que no se puede, pero no está segura.', '¿Los soldados de ceniza duermen de pie? Yo lo probé anoche y me caí.'] },
    { name: 'Mencía', role: 'Labradora', look: 3, stays: true, says: ['Este año la cebada viene bien. Si nos dejan recogerla tranquilos, llegamos a la primavera.', 'Los caballos de Brann me dejaron la era llena de agujeros. Todavía los estoy tapando.', w('Desde que te ocupaste de los lobos duermo con la ventana abierta. No lo hacía desde niña.', { if: 'lobos' })] },
    { name: 'Nuño', role: 'Carpintero', look: 0, says: ['Me rompí la pierna de joven y ahora me duele cuando va a llover. Acierto más que el pastor.', 'Este año he hecho más ataúdes que cunas. A ver si cambia la cosa.', w('Si vas a poner defensas, avísame. Con la madera me apaño bien.', { to: 'asalto' })] },
    { name: 'Teresa', role: 'Tabernera', look: 14, says: ['Aquí se le fía a todo el mundo. Ya me pagarán cuando puedan.', 'La taberna se llama La Cuba Honda porque mi padre se cayó dentro de una. Salió cantando.', w('Siéntate donde quieras, menos en esa silla. Es la de Marcos, el hermano de Tello. Se la estamos guardando.', { sky: 'night', no: 'lobo' })] },
    { name: 'Nela', role: 'Nieta de Elvira', look: 1, kid: true, stays: true, says: ['¿Es verdad que corres por las paredes? ¿Y por el techo también?', 'Mi abuela dice que no te moleste. ¿Te estoy molestando?', w('El ciervo duerme conmigo. Le he hecho una cama con una caja.', { if: 'cinco' })] },
    { name: 'Gonzalo', role: 'Ayudante de la fragua', look: 2, says: ['Trabajo con Oria. De momento solo me deja sujetar las tenazas, pero dice que voy bien.', 'Tello quiere ser arquero, soldado y herrero. Todo antes del viernes.', w('Estamos fundiendo las espadas de los soldados. Al calentarse hacen un ruido rarísimo, como si se quejaran.', { from: 'noche' })] },
    { name: 'Blasa', role: 'Curandera', look: 6, says: ['Si alguien que ha respirado ceniza te dice que ya no tiene frío, tráemelo corriendo. Es mala señal.', 'Agua hervida, vendas limpias y mucha paciencia. No tengo otra cosa, pero suele bastar.', w('Marcos está comiendo por tres. Eso es que la ceniza ya ha salido.', { from: 'hroald' })] },
    { name: 'Fermín', role: 'Pastor', look: 5, says: ['Me quedan ocho ovejas. Antes tenía cuarenta, pero cada año se llevaban unas cuantas.', 'Si vas al bosque, no te salgas del camino. Y si ves lobos, no eches a correr.', w('Ha vuelto a salir hierba en la ladera, de un día para otro. Las ovejas no se lo creen.', { if: 'ciervo' })] },
    { name: 'Luz', role: 'Hija de Mencía', look: 3, kid: true, says: ['En esa casa de ahí no vive nadie. He llamado y no abren.', 'Berta dice que el Ciervo es más alto que mi casa. Yo quiero verlo.', w('Mi madre ya me deja ir hasta el pozo yo sola. ¡Sola!', { from: 'berta2' })] },
    { name: 'Rodrigo', role: 'Almacenero', look: 7, says: ['Antes el almacén estaba lleno, pero todo era para el castillo. Ahora está medio vacío y es nuestro. Lo prefiero así.', 'Si buscas al escribano, suele estar en la casa del concejo. Si buscas cerveza, en la taberna.', w('Sin madera y sin hierro, el rey lo va a pasar mal este invierno.', { from: 'puerto' })] },
  ],
  port: [
    { name: 'Inés', role: 'Remendona', look: 12, stays: true, says: ['Siempre pongo dos platos. Mi marido está fuera y no me acostumbro a poner uno.', w('Mateo me escribió una vez. Tiene una letra horrible, pero me la sé de memoria.', { to: 'trono' }), w('Ahora que sé dónde está, espero mejor. Es raro, ¿verdad? He bajado su silla a la entrada.', { if: 'mateo_verdad', to: 'trono' }), w('Me dijiste que Mateo no estaba en la lista. Sé que no es verdad, pero gracias por intentarlo.', { if: 'mateo_mentira', to: 'trono' }), w('¡Ha vuelto Mateo! No se acuerda de nada, pero ha entrado en casa y se ha sentado en su silla, como si tal cosa.', { from: 'libre' })] },
    { name: 'Evaristo', role: 'Aduanero', look: 7, stays: true, says: ['Nueve años en la aduana sin que salga un solo barco. El sello lo tengo como nuevo.', w('Estoy repartiendo las cartas que quedaban, casa por casa. Ya me han invitado a merendar tres veces.', { if: 'cartas' })] },
    { name: 'Cosme', role: 'Pescador', look: 15, stays: true, says: ['Intenté salir cuarenta y dos veces, y cuarenta y dos veces me trajo el mar de vuelta. Al final me compré una cabra.', 'Hoy el agua está tranquila. Eso sí, no pases del cabo, que te la juega.', w('Tengo un nieto. ¡Un nieto! Y se llama Cosme, como yo. Se lo estoy contando a todo el mundo.', { if: 'cartas.Cosme' })] },
    { name: 'Pío', role: 'Hijo del estibador', look: 2, kid: true, says: ['He pescado un zapato. Si pesco el otro, te los vendo.', 'Estoy contando barcos. Hoy llevo cero. Ayer también cero.'] },
    { name: 'Martina', role: 'Redera', look: 10, says: ['Con Corvo me pasaba el día cosiendo banderas. Ahora vuelvo a coser redes, que es lo mío.', 'Este hilo lo hago yo. Aguanta más que la soga que vendían antes en la Lonja.'] },
    { name: 'Baltasar', role: 'Estibador', look: 9, says: ['Una vez cargué cuarenta cajas que no pesaban nada. Pregunté qué llevaban y me dijeron que mejor no preguntara.', 'El mar siempre acaba devolviéndolo todo. A mí me debe unas botas.'] },
    { name: 'Jacinta', role: 'Tabernera', look: 6, says: ['La taberna se llama El Ancla Seca porque de aquí no zarpa nadie desde hace nueve años.', 'Corvo tenía mesa propia y no pagaba nunca. Ahora se sienta donde haya sitio, como todos.'] },
    { name: 'Carmela', role: 'Sobrina de Jacinta', look: 1, kid: true, says: ['Corvo se tiñe la barba. Lo sé porque vi la toalla.', 'Si pegas la oreja a las tablas del muelle se oye el mar por debajo. Pruébalo.'] },
    { name: 'Damián', role: 'Carpintero de ribera', look: 11, says: ['Llevo nueve años construyendo barcos que no van a ninguna parte. Por lo menos me salen cada vez mejor.', w('Los barcos de Corvo los hice yo. Verlos arder me dio mucha pena, pero también un descanso.', { if: 'corvo_quema' }), w('Los barcos salen los martes con pescado y sal. Da gusto verlos trabajar para la gente.', { if: 'corvo_barcos' })] },
    { name: 'Rosalía', role: 'Pescadera', look: 14, says: ['Esto es de esta mañana. Lo de ahí es de ayer, y te lo dejo a mitad de precio.', 'Antes subíamos pescado al castillo tres veces por semana. Un día dejaron de pedirlo. Creo que allí ya no come nadie.'] },
  ],
  landing: [
    { name: 'Quico', role: 'Raquero', look: 13, says: ['Yo vivo de lo que trae el mar: maderas, cuerdas, algún barril. Esta semana ha traído gente.', 'Esas tablas son de tu barco. Quédatelas si las quieres, que a mí me da apuro vendértelas.'] },
    { name: 'Aurora', role: 'Mariscadora', look: 10, says: ['Cuando baja la marea hay almejas detrás de esas rocas. No se lo digas a nadie.', 'Maren se pasó toda la noche en la orilla buscando a la gente de tu barco. Ella no te lo va a contar.'] },
    { name: 'Simón', role: 'Farero', look: 15, says: ['Yo era el farero. El faro se cayó hace cuatro inviernos, y desde entonces encallan más barcos.', 'Desde aquí se ve el cabo. Ahí es donde los barcos se dan la vuelta solos. No me preguntes por qué.'] },
  ],
  mill: [
    { name: 'Bruno', role: 'Leñador', look: 5, says: ['Trabajábamos de sol a sol para el castillo y nos pagaban con pan duro. Ahora por lo menos el pan es bueno.', 'Hace doce años corté la última carga que subió al castillo antes de la nieve. Era encina de la buena.'] },
    { name: 'Casilda', role: 'Leñadora', look: 14, says: ['Cuidado con la sierra, que no perdona. Pregúntale a Ovidio por el dedo que le falta.', w('Los tocones están echando ramas nuevas. No había visto nada igual en mi vida.', { if: 'ciervo' })] },
    { name: 'Martín', role: 'Carretero', look: 0, says: ['De aquí a la mina hay un buen trecho, y casi todo cuesta arriba. Tómatelo con calma.', w('Ese carro era de Anselmo, un compañero. Subió al castillo hace doce años y no volvió. Se lo tengo engrasado, por si acaso.', { to: 'trono' }), w('¡Ha vuelto Anselmo! Vino a por su carro, como si hubiera sido ayer. Menos mal que lo tenía engrasado.', { from: 'libre' })] },
    { name: 'Ovidio', role: 'Afilador', look: 2, says: ['Si el hacha te cansa, es que no corta. Tráemela y te la dejo nueva.', 'Veo regular, pero afilo de oído. Por el ruido sé cuándo está.'] },
  ],
  mine: [
    { name: 'Olalla', role: 'Cocinera', look: 12, stays: true, says: ['Cuarenta y un mineros y una sola olla. No sé cómo lo hago, pero llega.', w('He puesto ocho platos más en la mesa. Ya sé que no van a venir, pero me quedo más tranquila.', { if: 'ocho' })] },
    { name: 'Genaro', role: 'Picador', look: 9, says: ['Ahí abajo hablamos bajito. Si gritas se te puede caer el techo encima, así que uno se acostumbra.', 'Llevo treinta años aquí. Ya huelo el hierro antes de verlo.'] },
    { name: 'Petra', role: 'Picadora', look: 3, says: ['Ysolde cuenta las lámparas cuando bajamos y cuando subimos. Si falta una, baja ella misma a buscarte.', 'La mejor veta está debajo de la Galería vieja, pero nadie quiere volver a picar ahí.', w('Con la ración entera se trabaja de otra manera. Y se duerme de otra manera.', { if: 'ysolde_libre' })] },
    { name: 'Isidro', role: 'Entibador', look: 0, says: ['Yo pongo las vigas. Si alguna cruje, sal corriendo y luego me avisas.', 'La galería del fondo la apuntalé yo, pero hace ya mucho. Ve con cuidado.'] },
    { name: 'Tomé', role: 'Herrero de la mina', look: 2, says: ['Hago treinta picos a la semana. Ya sueño con picos.', 'Si ves a Oria, dale recuerdos. Me enseñó el oficio, y también a decir palabrotas.'] },
  ],
};
/** Whoever turns up when a house is left empty. */
export const NEWCOMERS: Soul[] = [['Ramiro', 0], ['Leonor', 1], ['Bermudo', 5], ['Dulce', 6], ['Gaspar', 9], ['Sabina', 10], ['Tristán', 13], ['Juana', 14]].map(([name, look]) => ({ name: name as string, look: look as number, role: 'Ha llegado hace poco', says: ['Acabo de llegar. Vivía en las casas del norte, pero allí ya no queda nadie.', 'Me han dejado una casa y me han traído pan. No sé cómo voy a agradecérselo.'] }));

/** What anyone may say. */
export const COMMON: Word[] = [
  w('Métete bajo techo, que te vas a poner como una sopa.', { sky: 'rain' }), w('A la cebada le viene bien. A mis rodillas, no tanto.', { sky: 'rain' }), w('¡Cómo llueve! Y yo con la ropa tendida.', { sky: 'rain' }),
  w('Qué tarde se ha hecho. Yo me voy ya para casa.', { sky: 'night' }), w('De noche es mejor no salir del pueblo. Con los lobos no se juega.', { sky: 'night' }), w('Si suena el cuerno, métete en casa y cierra la puerta.', { sky: 'night', to: 'paso' }),
  w('Siéntate con nosotros, que hay sitio.', { room: 'tavern' }), w('La cerveza está buena hoy. La de ayer, regular.', { room: 'tavern' }), w('¿Has probado el guiso? Pídelo antes de que se acabe.', { room: 'tavern' }),
  w('Anoche dormí de un tirón. Hacía años que no me pasaba.', { from: 'oria', to: 'asalto' }), w('Dicen que vienen los soldados. ¿Tú crees que aguantaremos?', { from: 'asalto', to: 'asalto' }), w('He escondido lo poco que tengo debajo del suelo. Por si acaso.', { from: 'columnas', to: 'columnas' }), w('¿Oyes los tambores? Llevan así desde el amanecer.', { from: 'tello', to: 'columnas' }),
  w('Desde lo alto se ve el humo del castillo. Sale de día y de noche.', { from: 'noche', to: 'trono' }), w('Ayer discutí con mi vecino por una gallina. ¡Por una gallina! Qué gusto volver a esto.', { from: 'libre', if: 'apagar' }), w('A veces te callas a media frase y te cambia la voz. No te preocupes, ya nos hemos acostumbrado.', { from: 'libre', if: 'dormir' }), w('Ha vuelto mi primo. No se acuerda de nada, pero come como si llevara tres años sin probar bocado.', { from: 'libre' }),
  { t: '¿Necesitas algo? No tenemos mucho, pero si podemos ayudar...' }, { t: 'Yo pelear no sé, pero si hace falta cocinar para todos, cuenta conmigo.' }, { t: 'Gracias por lo que estás haciendo. No todo el mundo se habría quedado.' }, w('Los martes venían siempre los soldados. Hoy es martes y no ha venido nadie.', { from: 'santuario' }), w('Anoche vi un ciervo enorme al borde del bosque. Te juro que brillaba.', { if: 'ciervo' }),
];
/** Said to a stranger going through their shelves. */
export const PRYING = ['Coge lo que necesites, de verdad.', 'Ahí no hay nada, mira en el otro.', 'Si encuentras mi peine, avísame, que lo he perdido.', 'Tú como si estuvieras en tu casa.'];
/** Said by someone with a favour to ask when the hero walks by. */
export const CALLS = ['¿Tienes un momento?', 'Perdona, ¿puedo pedirte una cosa?', '¡Ah! Contigo quería hablar yo.'];

export interface Page { title: string; text: string }
/** What can be read in each house, in the order its books and papers lie. */
export const PAPERS: Record<string, Page[]> = {
  'Casa del concejo': [
    { title: 'Acta del concejo, 3 de noviembre', text: 'Nieva desde octubre y quedan once haces de leña para treinta y cuatro casas. Se acuerda repartirlos primero entre las familias con niños o ancianos.\n\nEl molinero vota en contra.' },
    { title: 'Acta del concejo, 19 de noviembre', text: 'Han llegado del castillo diez haces de leña de encina, sin ninguna carta. El carretero, Anselmo, no ha querido decir quién los manda.\n\nSe reparten esta misma tarde.' },
    { title: 'Acta del concejo, 2 de diciembre', text: 'Ha muerto Ena, la hija del rey. Dicen que de frío.\n\nEl resto de la página está tachado con tanta fuerza que se ha roto el papel.' },
    { title: 'Tributo de Aliso', text: 'Trigo, cuarenta sacos. Lana, doce vellones. Perros guardianes, tres.\n\nEn el margen han escrito: «El de Sancha muerde. Que vaya otro a buscarlo».' },
    { title: 'Padrón', text: 'Treinta y cuatro casas. Hay nueve nombres marcados con una raya. Una nota al pie lo explica: «Se los llevaron para la guardia del rey».' },
  ],
  'Casa de curas': [{ title: 'Cuaderno de Blasa', text: 'La ceniza entra por la boca. Primero se les quita el hambre y después el frío. Lo último que olvidan es su nombre.\n\nMientras lo recuerden, se puede hacer algo: sentarlos junto al fuego, lavarles la boca y hablarles mucho. No dejarlos solos.' }],
  'Almacén de Aliso': [{ title: 'Libro de entradas', text: '19 de noviembre. Diez haces de encina, seca y bien cortada. Los trae Anselmo, el carretero.\n\nLe he preguntado dos veces quién los manda. Dice que ha prometido no contarlo.' }],
  'Ermita del Ciervo': [{ title: 'Tablillas colgadas de un clavo', text: '«Para que Nuño vuelva a andar bien».\n«Para que mi hijo vuelva a casa».\n«Para que este mes no vengan los soldados».\n\nLa más pequeña no pide nada. Es el dibujo de un ciervo con cinco patas.' }],
  'Casa de la viuda Inés': [{ title: 'Una carta atada con una cinta', text: '«Inés: estoy bien. Nos dan de comer y de momento solo hacemos guardias. Vuelvo en primavera. No dejes que nadie se siente en mi silla. Mateo».\n\nTiene fecha de hace tres años. No hay más cartas.' }],
  Aduana: [
    { title: 'Registro de salidas', text: 'El último barco que consiguió marcharse lo hizo hace nueve años. Desde entonces, al lado de cada nombre pone lo mismo: «Ha vuelto».' },
    { title: 'Libro mayor de Corvo', text: 'Del rey: cuarenta hombres, a tres monedas cada uno.\nDe los pescadores: cinco monedas al mes por familia, para no llevarnos a nadie.\n\nAl final, subrayado: «Que no vean esto ni los unos ni los otros».' },
    { title: 'Correspondencia retenida', text: 'Una saca con ciento doce cartas, ordenadas por fecha. Todas tienen el envío pagado.\n\nLleva una etiqueta: «No repartir. Orden de Corvo».' },
    { title: 'Lista de enganche', text: 'Los apuntaban en una mesa de la taberna, ya de noche. Casi todos firmaron con una cruz.\n\nMás tarde, alguien ha escrito la misma palabra al lado de cada nombre: «Ceniza».' },
    { title: 'Aviso a los patrones', text: 'Ningún barco puede pasar del cabo. La corriente los devuelve a todos, haga el tiempo que haga.\n\nPor favor, dejen de intentarlo de noche. Ya hemos perdido a tres.' },
  ],
  'Casa de la capataz': [
    { title: 'Cuaderno de raciones', text: 'Una lista con cuarenta y un nombres y lo que come cada uno. La ración más pequeña de todas es la de Ysolde.' },
    { title: 'Orden con sello real', text: '«Ocho mineros se han negado a trabajar. Que se queden de guardia en la entrada, donde los demás puedan verlos. La ceniza se encargará de que obedezcan».' },
    { title: 'Una carta sin acabar', text: '«Majestad: los ocho que se negaron eran los mejores picadores que he tenido. Le escribo para pedirle»\n\nNo sigue. Debajo hay otras once cartas que empiezan igual y se cortan en el mismo sitio.' },
  ],
  'Galería vieja': [{ title: 'Nombres en la roca', text: 'Rui. Telmo. Beltrán. Aldonza. Gil. Froilán. Urraca. Nicasio.\n\nDebajo, con la misma herramienta: «Dijeron que no».' }],
  'Torre del homenaje': [
    { title: 'La mesa de Ena', text: 'Un peine, una vela que alguien sigue encendiendo y una lista con letra de niña:\n\n«Para llevar a Aliso: mi leña, dos mantas y un gorro para Tello. El gato no quiere ir».\n\nLa cesta de la leña está vacía.' },
    { title: 'Libro del mayordomo', text: 'Leña de octubre. Cocinas, treinta haces. Guardia, veinte. Cuarto de la niña, diez.\n\nLos diez últimos están tachados. Al lado pone: «Enviados fuera. La niña me ha pedido que no lo comente».' },
    { title: 'Carta de Aldric a Berta', text: '«Berta: Ena me pregunta si el Ciervo pasa frío por las noches. Dile que no, que está bien. Y que se abrigue ella, que la oigo toser desde mi cuarto».' },
    { title: 'Un dibujo', text: 'Un hombre con corona, una mujer con bastón, un ciervo, una niña y un gigante de piedra, todos cogidos de la mano.\n\nAl gigante le ha pintado zapatos.' },
    { title: 'Orden de guardia', text: '«Que nadie baje a los sótanos y que nadie suba de ellos. Si la oís cantar, no le contestéis».' },
    { title: 'Cuentas del castillo', text: 'El primer año se compraban pan, vino, carne y velas. El cuarto, solo velas.\n\nDesde el noveno no hay ninguna anotación.' },
  ],
  Oratorio: [
    { title: 'Libro de horas', text: 'En los márgenes, alguien ha escrito la misma pregunta una y otra vez, con la letra cada vez más pequeña: «¿Y si no es ella?».' },
    { title: 'Cancionero', text: 'Falta una página, arrancada con mucho cuidado. Según el índice, era «El ciervo que esperaba la primavera».\n\nAl lado hay una nota: «La de Ena».' },
  ],
};
export const PLAIN: Page = { title: 'Cuentas y nombres', text: 'Sacos de grano, jornales y pequeñas deudas.' };

/** One thing to do on the way: look into something, talk to someone, hand something over, thin a pack out or pray. */
export type Stage = { hint: string } & ({ k: 'look'; in: string; kind: Thing['k']; i: number; label: string; page: Page } | { k: 'tell'; who: string; lines: Line[] } | { k: 'give'; who: string; cost: Partial<Cost>; lines: Line[]; short: string } | { k: 'slay'; foe: string; n: number; zone: string; dx: number; dz: number });
export interface Errand { id: string; title: string; who: string; zone: string; from: StepId; ask: Line[]; yes: string; stages: Stage[]; /** What the journal keeps once it is over. */ note: string; pay: { gold?: number; shards?: number; xp?: number; item?: number; wood?: number }; /** Said on screen when it is done. */ thanks: string }
const v = (text: string, cue: Cue & Pick<Line, 'pick'> = {}): Line => ({ who: 'vecino', text, ...cue }), oria = (text: string, cue: Cue = {}): Line => ({ who: 'oria', text, ...cue }), maren = (text: string, cue: Cue & Pick<Line, 'pick'> = {}): Line => ({ who: 'maren', text, ...cue });
const EIGHT: Page = { title: 'Nombres en la roca', text: 'Rui. Telmo. Beltrán. Aldonza. Gil. Froilán. Urraca. Nicasio.\n\nDebajo, con la misma herramienta: «Dijeron que no».' };

export const ERRANDS: Errand[] = [
  {
    id: 'hornada', title: 'La hornada', who: 'Sancha', zone: 'aliso', from: 'obras', yes: 'Te traeré la leña.',
    ask: [v('Mira, tengo harina para todo el invierno y no puedo hacer pan. Los soldados se llevaron la leña, y el horno lleva tres días apagado.', { mood: 'tired' }), v('Con cuarenta cargas de madera tendría de sobra. ¿Podrías conseguírmelas?', { shot: 'close' })],
    stages: [{ k: 'give', who: 'Sancha', cost: { wood: 40 }, hint: 'Llévale 40 de madera a Sancha', short: 'Necesitas 40 de madera', lines: [v('¡Qué maravilla! Déjala ahí, al lado del horno. No, espera, mejor ahí.', { mood: 'bright' }), v('Dentro de una hora va a oler a pan en todo el pueblo. Quédate, que el primero es para ti.', { mood: 'warm', shot: 'close' })] }],
    note: 'Le he llevado leña a Sancha. Vuelve a haber pan en Aliso.', pay: { xp: 60, shards: 3 }, thanks: 'Vuelve a haber pan en la tahona',
  },
  {
    id: 'lobos', title: 'Los lobos de la era', who: 'Mencía', zone: 'aliso', from: 'obras', yes: 'Iré a verlos.',
    ask: [v('Por las noches bajan unos lobos y se sientan al borde de la era. No atacan, solo miran la casa. Mis hijos ya no quieren salir.', { mood: 'low' }), v('Berta dice que eran del santuario y que andan perdidos, los pobres. Yo lo siento mucho, pero tengo niños en casa.', { shot: 'close' })],
    stages: [{ k: 'slay', foe: 'wolf', n: 5, zone: 'aliso', dx: 96, dz: -62, hint: 'Acaba con los lobos que rondan la era' }, { k: 'tell', who: 'Mencía', hint: 'Cuéntaselo a Mencía', lines: [v('¿Cinco? Yo había contado cuatro. Madre mía, menos mal que no salí.'), v('Toma, esto lo tenía guardado para el tributo. Prefiero que lo tengas tú.', { do: 'Reach', mood: 'warm', shot: 'close' })] }],
    note: 'Los lobos ya no rondan la casa de Mencía.', pay: { gold: 60, item: 1, xp: 80 }, thanks: 'En la era vuelven a dormir tranquilos',
  },
  {
    id: 'cinco', title: 'El ciervo de cinco patas', who: 'Nela', zone: 'aliso', from: 'santuario', yes: 'Yo te lo busco.',
    ask: [v('He perdido mi ciervo de madera. Tiene cinco patas: se le rompió una y mi abuelo le puso dos, para que no se cayera.', { mood: 'sad' }), v('Creo que me lo dejé en el almacén, detrás de los sacos. Es que ahí no me dejan jugar. No se lo dirás a Rodrigo, ¿verdad?', { shot: 'close', mood: 'low' })],
    stages: [{ k: 'look', in: 'Almacén de Aliso', kind: 'search', i: 1, label: 'Mirar detrás de los sacos', hint: 'Busca detrás de los sacos del almacén', page: { title: 'Un ciervo de madera', text: 'Cabe en la palma de la mano. Tiene el lomo muy gastado, de llevarlo siempre encima.\n\nTiene cinco patas.' } }, { k: 'tell', who: 'Nela', hint: 'Devuélveselo a Nela', lines: [v('¡Es él! ¡Es él! Una, dos, tres, cuatro y cinco. ¡Están todas!', { mood: 'bright', do: 'Hurrah' }), v('Gracias. Si un día estás triste, te lo presto. Pero solo un rato, ¿eh?', { mood: 'warm', shot: 'close' })] }],
    note: 'He encontrado el ciervo de madera de Nela.', pay: { shards: 4, xp: 60 }, thanks: 'Nela ha recuperado su ciervo',
  },
  {
    id: 'casa', title: 'La casa cerrada', who: 'Elvira', zone: 'aliso', from: 'berta2', yes: 'Entraré a mirar.',
    ask: [v('Habrás visto que en Aliso hay una casa cerrada. Nadie te va a hablar de ella. A mí también me cuesta.', { mood: 'low' }), v('Era de Anselmo, el carretero. No tiene echada la llave. Entra y míralo tú, que yo no tengo valor para contártelo.', { shot: 'close', mood: 'sad' })],
    stages: [
      { k: 'look', in: 'Casa cerrada', kind: 'search', i: 0, label: 'Mirar en el arcón del carretero', hint: 'Entra en la casa cerrada de Aliso', page: { title: 'Nota de Anselmo, carretero', text: '«Del castillo a Aliso, diez haces de leña de encina. Los manda Ena, la hija del rey. Son los de su cuarto.\n\nDice que ella se apaña con una manta y que en Aliso hay niños pequeños. Me ha hecho prometer que no se lo diré a su padre».' } },
      { k: 'look', in: 'Casa del concejo', kind: 'read', i: 2, label: 'Leer lo que está tachado', hint: 'Busca el acta de diciembre en la casa del concejo', page: { title: 'Acta del concejo, 2 de diciembre', text: 'Al trasluz todavía se puede leer:\n\n«Ha muerto de frío, y la leña que hemos quemado era la suya. Anselmo dice que hay que subir a contárselo al rey. El concejo vota que no. Se acuerda no volver a hablar de esto».' } },
      { k: 'tell', who: 'Lope', hint: 'Pregunta a Lope, el escribano', lines: [v('Lo escribí yo, y lo taché yo también. Teníamos miedo de lo que haría el rey si se enteraba.', { mood: 'low' }), v('Anselmo subió él solo a contárselo, y no volvió. A la semana lo vi pasar por el camino, cubierto de ceniza, haciendo guardia.', { shot: 'close', mood: 'sad' }), v('Le cerramos la casa para no tener que verla. Llevamos doce años así.', { shot: 'over', pick: [{ text: 'El rey tiene que saberlo.', set: 'casa_rey', then: [v('Sí, tienes razón. Ojalá te atrevas tú, porque nosotros no hemos sido capaces.', { mood: 'warm' })] }, { text: 'Lo hecho, hecho está.', set: 'casa_calla', then: [v('Eso nos dijimos entonces. No funciona, te lo aseguro.', { mood: 'tired' })] }] })] },
      { k: 'tell', who: 'Elvira', hint: 'Vuelve con Elvira', lines: [v('Entonces ya lo sabes. Pues mira, lo voy a decir en voz alta, que no lo he dicho nunca.', { mood: 'low' }), v('Nos calentamos con la leña de esa niña. Yo tenía en brazos a mi nieta, recién nacida, y no quise preguntar de dónde había salido.', { shot: 'close', mood: 'sad' }), v('Nela va a cumplir doce años. Está viva gracias a ella. Me acuerdo todas las noches.', { shot: 'over', beat: 0.6, mood: 'sad' })] },
    ],
    note: 'Ena regaló a Aliso la leña de su cuarto. Cuando el pueblo lo supo, ella ya había muerto, y nadie se atrevió a contárselo al rey.', pay: { shards: 10, xp: 220 }, thanks: 'Elvira ha podido contarlo por fin',
  },
  {
    id: 'mateo', title: 'La silla de Mateo', who: 'Inés', zone: 'port', from: 'puerto', yes: 'Miraré en la Aduana.',
    ask: [v('Mi marido se fue de soldado hace tres años. Me escribió que volvía en primavera, y no he sabido nada más.', { mood: 'low' }), v('En la Aduana tienen una lista con todos los que se llevaron, pero a mí no me dejan verla. ¿Podrías mirar si está Mateo?', { shot: 'close' })],
    stages: [
      { k: 'look', in: 'Aduana', kind: 'read', i: 3, label: 'Buscar a Mateo en la lista', hint: 'Busca la lista de enganche en la Aduana', page: { title: 'Lista de enganche', text: '«Mateo, redero, de Puerto Ámbar. Ha preguntado si se puede llevar su silla».\n\nAl lado, con otra tinta, han escrito: «Ceniza».' } },
      { k: 'tell', who: 'Inés', hint: 'Vuelve con Inés', lines: [v('No me mires así, que me estás asustando. ¿Estaba en la lista?', { shot: 'close', pick: [{ text: 'Sí. Es soldado de ceniza.', set: 'mateo_verdad', then: [v('Vale. Vale... Entonces sigue por ahí, en alguna parte.', { beat: 0.8, mood: 'sad' }), v('Pues voy a dejar su silla donde está. Por si un día se le quita eso y encuentra el camino a casa.', { shot: 'over', mood: 'warm' })] }, { text: 'No, no estaba.', set: 'mateo_mentira', then: [v('Gracias. Mientes fatal, pero gracias.', { beat: 0.6, mood: 'sad' }), v('Voy a seguir poniendo su plato en la mesa. ¿Te parece una tontería?', { shot: 'over', mood: 'low' })] }] })] },
    ],
    note: 'Mateo, el marido de Inés, está en la lista de los soldados de ceniza.', pay: { gold: 40, shards: 5, xp: 140 }, thanks: 'Inés te ha arreglado la capa',
  },
  {
    id: 'cartas', title: 'Ciento doce cartas', who: 'Evaristo', zone: 'port', from: 'puerto', yes: 'Yo las reparto.',
    ask: [v('Necesito ayuda con una cosa que me da mucha vergüenza. Corvo me prohibió repartir el correo, y llevo nueve años guardando una saca llena de cartas.', { mood: 'low' }), v('De casi todas ya no encuentro al dueño, pero hay tres que sí. Están en la mesa de la Aduana. ¿Las llevarías tú? Yo no me atrevo a mirarlos a la cara.', { shot: 'close' })],
    stages: [
      { k: 'look', in: 'Aduana', kind: 'read', i: 2, label: 'Coger las tres cartas', hint: 'Coge las cartas en la Aduana', page: { title: 'Tres cartas', text: 'La primera es para Cosme, el pescador. Por la letra, la escribió una mujer joven.\nLa segunda es para la herrera de Aliso y lleva el sello de un comerciante.\nLa tercera no tiene nombre. Pone: «Para la barquera que esperó en mi puerta».' } },
      { k: 'tell', who: 'Cosme', hint: 'Lleva la primera carta a Cosme', lines: [v('¿Para mí? Es de mi hija. Léemela tú, anda, que sin las gafas no veo nada.', { mood: 'bright' }), v('Que tengo un nieto... Que ya anda. ¡Y que le han puesto Cosme!', { shot: 'close', mood: 'bright' }), v('¿De cuándo es la carta? ¿De hace nueve años? Entonces ya estará hecho un hombrecito.', { shot: 'over', mood: 'warm' })] },
      { k: 'tell', who: 'oria', hint: 'Lleva la segunda carta a Oria', lines: [oria('Es un pedido. Mil arados, para entregar en mayo.'), oria('De hace nueve años. Aquel mayo yo estaba haciendo espadas.', { shot: 'close', mood: 'low', beat: 0.6 }), oria('Déjamela, que la voy a colgar en la fragua. Voy con un poco de retraso, pero ese encargo lo termino.', { shot: 'over', mood: 'warm' })] },
      { k: 'tell', who: 'maren', hint: 'Lleva la última carta a Maren', lines: [maren('A ver... Es del médico. Del médico al que fui a buscar.'), maren('«Señora: una criada me contó, años después, que una mujer había esperado tres días delante de mi casa y se había marchado sin llamar a la puerta».', { shot: 'close', mood: 'low' }), maren('«Estuve en casa los tres días. Si hubiera llamado, habría ido con usted».', { beat: 0.5, mood: 'sad' }), maren('Es que era una casa muy grande, y yo llevaba las botas llenas de barro. Me dio vergüenza.', { beat: 1.2, shot: 'over', mood: 'sad', pick: [{ text: 'No podías saberlo.', then: [maren('Podía haber llamado. Solo tenía que llamar.', { shot: 'close', mood: 'sad' })] }, { text: 'Lo siento mucho, Maren.', then: [maren('Gracias. A Oria le dije que el médico no quiso venir. Tendría que contarle la verdad.', { shot: 'close', mood: 'low' })] }] }), maren('Déjame un rato, ¿vale? Se me pasa enseguida.', { shot: 'two', mood: 'low' })] },
      { k: 'tell', who: 'Evaristo', hint: 'Vuelve con Evaristo', lines: [v('¿Se las has dado? ¿Y qué han dicho? ¿Se han enfadado mucho?', { mood: 'urgent' }), v('Voy a repartir las que quedan. Todas. Mañana mismo empiezo, casa por casa, y pido perdón en cada puerta.', { shot: 'close', mood: 'warm' })] },
    ],
    note: 'He entregado tres cartas con nueve años de retraso. Maren nunca llegó a llamar a la puerta del médico.', pay: { gold: 80, shards: 8, xp: 220 }, thanks: 'Evaristo vuelve a repartir el correo',
  },
  {
    id: 'ocho', title: 'Los ocho', who: 'Olalla', zone: 'mine', from: 'puerto', yes: 'Iré a leerlos.',
    ask: [v('¿Te acuerdas de los guardias que había en la entrada de la mina? Eran ocho compañeros nuestros. Los mataron por negarse a trabajar para el rey.', { mood: 'low' }), v('Ya descansan, pero nadie se ha despedido de ellos. Sus nombres están en la Galería vieja. ¿Irías a leerlos? Y luego dilos en voz alta en la ermita de Aliso, que para ellos era importante.', { shot: 'close' })],
    stages: [
      { k: 'look', in: 'Galería vieja', kind: 'read', i: 0, label: 'Leer los nombres', hint: 'Los nombres están grabados en la Galería vieja', page: EIGHT },
      { k: 'look', in: 'Ermita del Ciervo', kind: 'pray', i: 0, label: 'Decir los ocho nombres', hint: 'Dilos en voz alta en la Ermita del Ciervo, en Aliso', page: { title: 'Ocho nombres', text: 'Los dices despacio, uno detrás de otro. No hay nadie más en la ermita.\n\nCuando terminas, te quedas un rato en silencio.' } },
      { k: 'tell', who: 'Olalla', hint: 'Vuelve con Olalla', lines: [v('Gracias. Gil era zurdo, y lo ponía todo perdido al comer. Aldonza cantaba fatal y no se callaba nunca.', { mood: 'warm' }), v('Eso no está escrito en ninguna parte, así que te lo cuento a ti. Así ya somos dos los que nos acordamos.', { shot: 'close', mood: 'warm' })] },
    ],
    note: 'Rui, Telmo, Beltrán, Aldonza, Gil, Froilán, Urraca y Nicasio. Dijeron que no.', pay: { shards: 8, xp: 200 }, thanks: 'Los ocho mineros han tenido su despedida',
  },
];
