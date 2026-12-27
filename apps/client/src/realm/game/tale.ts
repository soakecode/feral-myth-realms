import { COARSE } from './input.js';

/** Words of Vorna: who speaks, what they say, what they do meanwhile and what is remembered. Rules live in story.ts, the staging in scene.ts. */
export type Who = 'maren' | 'oria' | 'tello' | 'berta' | 'ysolde' | 'corvo' | 'hroald' | 'aldric' | 'ena' | 'lobo' | 'oso' | 'cuervo' | 'ciervo' | 'bestia' | /** Whoever of the island the hero is talking to. */ 'vecino' | /** The hero. */ 'yo';
/** Those with a face, a name and a place in the story. */
export type Named = Exclude<Who, 'bestia' | 'vecino' | 'yo'>;
type RGB = [number, number, number];
export interface Person { name: string; role: string; tone: string; about: string; parts?: string[]; /** Worn in battle and taken off to talk. */ helm?: string; tint?: RGB; scale?: number }
export const PEOPLE: Record<Named, Person> = {
  maren: { name: 'Maren', role: 'Barquera', tone: '#8fc7d6', about: 'Barquera y contrabandista. Me sacó del agua la noche del naufragio. Lleva nueve años buscando la manera de salir de la isla.', parts: ['coat~'], tint: [0.088, 0.185, 0.21], scale: 0.97 },
  oria: { name: 'Oria', role: 'Herrera de Aliso', tone: '#f0a45e', about: 'Herrera de Aliso. Hizo las primeras espadas del ejército de ceniza, cuando aún se fiaba del rey. Ahora hace focos.', parts: ['smith~'], tint: [0.085, 0.13, 0.08], scale: 1 },
  tello: { name: 'Tello', role: 'Aprendiz de Oria', tone: '#e6d27a', about: 'Tiene catorce años y ayuda a Oria en la fragua. A su hermano Marcos se lo llevaron de soldado.', parts: ['tunic^'], tint: [0.45, 0.355, 0.17], scale: 0.85 },
  berta: { name: 'Berta', role: 'Guardesa del santuario', tone: '#9ad6a4', about: 'Cuida el santuario del Ciervo. Es ciega, y crió a Ena, la hija del rey.', parts: ['robe', 'staff'], tint: [0.3, 0.38, 0.3], scale: 0.95 },
  ysolde: { name: 'Ysolde', role: 'Capataz de la mina', tone: '#c9b3a0', about: 'Capataz de la mina. Obedecía al rey para que sus cuarenta y un mineros pudieran comer.', parts: ['coat'], helm: 'kettleHat', tint: [0.3, 0.17, 0.11], scale: 1.08 },
  corvo: { name: 'Corvo', role: 'Dueño de Puerto Ámbar', tone: '#d58ad0', about: 'Pirata. Cobraba al rey por llevarle hombres y a los pescadores por no llevarse a los suyos.', parts: ['coat', 'cape'], helm: 'bearHood', tint: [0.16, 0.066, 0.155], scale: 1.1 },
  hroald: { name: 'Hroald', role: 'Capitán del Paso del Cuervo', tone: '#a9bfe6', about: 'Juró guardar el camino al castillo hace veintitrés años, cuando el rey era otro hombre.', parts: ['guardian', 'cape'], helm: 'wolfHelm', tint: [0.1, 0.13, 0.2], scale: 1.14 },
  aldric: { name: 'Aldric', role: 'Rey de Vorna', tone: '#e07a5f', about: 'Fue un buen rey. Cuando murió su hija bajó a la Brasa a pedirle que se la devolviera.', parts: ['guardian', 'cape'], tint: [0.05, 0.035, 0.045], scale: 1.2 },
  ena: { name: 'Ena', role: 'Hija del rey', tone: '#ffe3b0', about: 'Hija de Aldric. Prestaba su voz al Ciervo. Murió con once años, en un invierno sin leña.', parts: ['robe^'], tint: [0.085, 0.17, 0.3], scale: 0.78 },
  lobo: { name: 'El Lobo', role: '', tone: '#8db6ff', about: '' }, oso: { name: 'El Oso', role: '', tone: '#ff9170', about: '' }, cuervo: { name: 'El Cuervo', role: '', tone: '#c3a2ff', about: '' }, ciervo: { name: 'El Ciervo', role: '', tone: '#a6eab4', about: '' },
};

/** The spirit in which something is said. */
export type Mood = 'warm' | 'bright' | 'low' | 'sad' | 'tired' | 'urgent' | 'dry' | 'stern';
/** From where it is seen: from afar, both side by side, past a shoulder, the face, walking before them, beside or after them, and past the speaker to what they show. */
export type Frame = 'wide' | 'two' | 'over' | 'close' | 'ahead' | 'side' | 'behind' | 'beyond';
/** What goes with the words: written in the script the way a play has its stage directions. Places are those of scene.ts. */
export interface Cue {
  mood?: Mood; shot?: Frame; /** Seconds of silence before it. */ beat?: number;
  /** A gesture of whoever speaks, by the name of the movement. */ do?: 'Point' | 'Shrug' | 'Wave' | 'Bow' | 'Reach' | 'Clap' | 'Hurrah' | 'Talk1' | 'Talk2' | 'Talk3';
  /** A place they look at or point to. */ at?: string;
  /** From here on they walk together to a place. */ go?: string; /** Metres a second, when it is not a stroll. */ pace?: number;
  /** Kept for when they arrive; for when they have sat down there; for when whoever was down is on their feet. */ there?: boolean; sit?: boolean; up?: boolean;
  /** The hero goes down on one knee beside whoever cannot stand. */ kneel?: boolean;
  /** Somebody comes running to say it; somebody goes away. */ enter?: Named; leave?: Named;
}
export interface Pick { text: string; /** Remembered for later. */ set?: string; /** What is said back, before the scene goes on. */ then?: Line[] }
/** Words between *asterisks* carry the weight of the sentence. */
export interface Line extends Cue { who: Who; text: string; pick?: Pick[]; /** Only said when this has happened. */ if?: string }

export const SCENES: Record<string, Line[]> = {
  maren: [
    { who: 'maren', text: '¡Anda, si ya estás en pie! Ven, siéntate al fuego, que estás tiritando.', mood: 'bright', do: 'Wave', shot: 'wide', go: 'fire' },
    { who: 'maren', sit: true, shot: 'two', mood: 'warm', text: 'Soy Maren. Te encontré esta mañana en la orilla, abrazando una tabla. El barco se partió contra las rocas.', pick: [
      { text: '¿Dónde estoy?', then: [{ who: 'maren', shot: 'close', text: 'En Vorna. Es una isla, y tiene trampa: se puede llegar, pero no se puede salir. Pasas el cabo y la corriente te trae de vuelta. Yo llevo *nueve* años intentándolo.' }] },
      { text: '¿Se ha salvado alguien más?', then: [{ who: 'maren', shot: 'close', mood: 'low', text: 'No he visto a nadie, y he buscado toda la noche. Lo siento mucho. El mar de aquí te deja llegar, pero luego no te deja marchar. Yo llevo *nueve* años intentándolo.' }] }] },
    { who: 'maren', mood: 'low', shot: 'over', text: 'Y en tierra tampoco están las cosas para tirar cohetes. Aquí manda el rey Aldric, y sus soldados no son como los de otros sitios. Van cubiertos de ceniza. Muchos ya estaban *muertos* cuando los reclutaron.' },
    { who: 'bestia', beat: 0.9, text: '¿Me oyes? Por fin. Llevo años llamando y nadie me contestaba.' },
    { who: 'maren', beat: 0.5, shot: 'close', text: 'Oye, ¿estás bien? Te has quedado con la mirada perdida.', pick: [
      { text: 'He oído una voz.', then: [{ who: 'maren', text: 'Pues no eres la primera persona a la que le pasa. La gente mayor dice que las Bestias de la isla hablan con quien ellas quieren. Pregúntale a Berta, la del santuario. Pero a los soldados, ni una palabra.' }] },
      { text: 'Estoy bien. Es el cansancio.', then: [{ who: 'maren', mood: 'warm', text: 'Normal, después de la noche que has pasado. Pero si oyes voces me lo dices, ¿eh? En esta isla le pasa a más gente de la que crees.' }] }] },
    { who: 'maren', up: true, shot: 'two', text: 'Mira, sacarte de aquí no puedo. Lo que sí puedo es darte algo para que te defiendas.' },
    { who: 'maren', do: 'Reach', shot: 'over', text: 'Esto es un foco. Se llama Colmillo y lo hizo Oria, la herrera de Aliso. Lleva dentro una chispa de fuego, y la dispara cuando aprietas aquí. Cógelo sin miedo.' },
    { who: 'maren', go: 'targets', shot: 'ahead', text: 'Ven, que he puesto unos espantapájaros ahí delante para que practiques.' },
    { who: 'maren', shot: 'side', text: 'Los soldados de ceniza casi no notan el dolor. Les das en el pecho y siguen viniendo. Tú apunta a la *cabeza*.', pick: [
      { text: '¿Por qué me ayudas?', then: [{ who: 'maren', shot: 'ahead', mood: 'warm', text: 'Porque a mí también me sacó alguien del agua, hace mucho. Y porque luego te voy a pedir un favor, no te voy a engañar.' }] },
      { text: '¿Van a venir a por mí?', then: [{ who: 'maren', shot: 'ahead', mood: 'low', text: 'Seguro. Desde el castillo se ve toda la costa, y un barco hundido llama la atención. Mejor que te pillen con eso en la mano.' }] }] },
    { who: 'maren', there: true, at: 'dummies', do: 'Point', shot: 'beyond', text: 'Ahí los tienes, los tres. Túmbalos y luego hablamos.' },
  ],
  maren2: [
    { who: 'maren', go: 'road', shot: 'two', mood: 'bright', text: 'Oye, pues se te da bien. *Muy* bien, de hecho. Ven, te acompaño hasta el camino.' },
    { who: 'maren', shot: 'ahead', text: 'Por aquí se llega a Aliso, el pueblo más cercano. Hoy es día de tributo, así que estará Brann, el recaudador, con unos cuantos soldados.' },
    { who: 'maren', shot: 'side', mood: 'low', text: 'Se llevan el grano, la leña y, cuando les falta gente, a los jóvenes. Si consigues echarlos, en Aliso tendrás amigos para toda la vida. Y aquí hacen falta amigos.', pick: [
      { text: '¿A quién busco allí?', then: [{ who: 'maren', text: 'A Oria, la herrera, la que hizo tu foco. Dile que vas de mi parte y que la deuda está pagada.' }] },
      { text: '¿Y ese favor?', then: [{ who: 'maren', text: 'Es fácil. Busca a Oria, la herrera, y cuéntale que te he ayudado yo. Dile que la deuda está pagada.' }] }] },
    { who: 'maren', shot: 'close', text: 'Ella ya sabe de qué va.', pick: [
      { text: '¿Qué deuda?', then: [{ who: 'maren', mood: 'sad', text: 'Hace doce años me mandó al continente a buscar a un médico. Era urgente, y volví sin él. Murió una niña. Otro día te lo cuento bien, ¿vale?' }] },
      { text: 'Se lo diré.', then: [{ who: 'maren', mood: 'warm', text: 'Gracias. Hace doce años que no nos hablamos y... Bueno, eso. Gracias.' }] }] },
    { who: 'maren', there: true, at: 'far', do: 'Point', shot: 'beyond', text: 'Es todo recto, no tiene pérdida. Y si te cansas de andar, silba: hay un caballo suelto por ahí que se deja montar.' },
    { who: 'maren', do: 'Wave', shot: 'two', mood: 'warm', text: 'Venga, que se te va la mañana. Y ten cuidado, ¿vale?' },
  ],
  oria: [
    { who: 'oria', shot: 'two', text: 'Ese foco lo hice yo. Te manda Maren, ¿verdad?', pick: [
      { text: 'Dice que la deuda está pagada.', then: [{ who: 'oria', shot: 'close', mood: 'dry', text: 'Doce años sin aparecer por aquí y me manda recado. Dile que venga un día a cenar, anda, que a mí no me debe nada.' }] },
      { text: 'Me sacó del agua.', then: [{ who: 'oria', shot: 'close', mood: 'warm', text: 'Eso es muy suyo. Va de dura, pero no ha dejado a nadie en la orilla en su vida. Dile que venga un día a cenar, anda, que ya va siendo hora.' }] }] },
    { who: 'oria', go: 'bench', shot: 'ahead', text: 'Soy Oria. Y gracias por lo de Brann, de verdad. Llevaba seis años vaciándonos la despensa. Ven, vamos a sentarnos un momento.' },
    { who: 'oria', shot: 'side', mood: 'low', text: 'Esto antes estaba lleno de gente. Ahora la mitad de las casas están vacías. A unos se los llevaron de soldados y otros se han ido muriendo.', pick: [
      { text: '¿Cómo es el rey?', then: [
        { who: 'oria', shot: 'ahead', text: 'Era un buen hombre, aunque ahora cueste creerlo. Hace doce años se le murió la hija, Ena. Tenía once años, y él no lo pudo soportar.' },
        { who: 'oria', shot: 'behind', mood: 'low', text: 'Debajo del castillo hay un fuego muy antiguo, la Brasa. Bajó hasta allí y le pidió que se la devolviera. Lo que subió con él se parece a Ena, pero no es *ella*. Y desde entonces los muertos se levantan y le obedecen.' }] },
      { text: '¿Qué son los soldados de ceniza?', then: [
        { who: 'oria', shot: 'ahead', mood: 'low', text: 'Casi todos son muertos que han vuelto a levantarse. A los vivos les hacen respirar ceniza hasta que se olvidan de quiénes son.' },
        { who: 'oria', shot: 'behind', text: 'La ceniza sale de un fuego que hay debajo del castillo, la Brasa. Al rey se le murió la hija y bajó a pedirle que se la devolviera. Subió con algo que se le parece, y esto es lo que pagamos a cambio.' }] }] },
    { who: 'oria', sit: true, shot: 'two', mood: 'low', text: 'Las primeras espadas de ese ejército las hice yo. Me las encargó el rey, y yo entonces me fiaba de él. Así que esto también es cosa mía.' },
    { who: 'oria', do: 'Reach', shot: 'over', text: 'Toma, esto es la Garra. Disparas a un tejado, a un árbol o a lo que quieras, se engancha y te lleva hasta allí.' },
    { who: 'oria', shot: 'close', text: 'Y este es Enjambre, que dispara muy rápido. Cuando tumbes a uno de ceniza, recoge las esquirlas que suelta. Con eso te puedo mejorar los focos.' },
    { who: 'tello', enter: 'tello', shot: 'wide', mood: 'urgent', text: '¡Oria! ¡Oria! ¿Puedo ir yo también? Que sé disparar. Bueno, sé apuntar. ¿Puedo?' },
    { who: 'oria', shot: 'close', mood: 'dry', at: 'tello', text: 'Tú puedes ir a por clavos, Tello, que nos van a hacer mucha falta.' },
    { who: 'oria', up: true, leave: 'tello', shot: 'two', text: 'Cuando vean que Brann no vuelve mandarán soldados, y aquí no tenemos ni una triste valla. ¿Nos echas una mano? Con *tres* defensas ya podríamos aguantar.' },
  ],
  berta: [
    { who: 'berta', shot: 'over', mood: 'warm', text: 'Pasa, pasa, no te quedes ahí. No veo nada, pero te llevo oyendo desde la curva del camino.' },
    { who: 'berta', go: 'altar', shot: 'wide', text: 'Soy Berta. Cuido de este sitio. Ven, vamos a dar una vuelta, que si me quedo quieta se me duermen las piernas.' },
    { who: 'berta', shot: 'side', text: 'Los lobos que has echado eran de aquí, ¿sabes? Venían a comer de mi mano. Desde que el rey cerró el santuario se han vuelto locos.' },
    { who: 'berta', shot: 'ahead', text: 'Esta es la casa del Ciervo. En la isla hay cuatro Bestias: el Ciervo, el Lobo, el Oso y el Cuervo. Entre las cuatro mantenían dormida a la Brasa, el fuego que hay debajo de la montaña.', pick: [
      { text: 'Una de ellas me habla.', then: [
        { who: 'berta', shot: 'close', text: 'Ya me parecía a mí. Cuando te habla dejas de respirar un momento. A Ena le pasaba lo mismo.' },
        { who: 'berta', shot: 'behind', mood: 'warm', text: 'No te asustes, que no es nada malo. Cada Bestia necesita a una persona que le preste la voz, y la tuya te ha elegido a *ti*.' }] },
      { text: '¿Y por qué se despertó?', then: [
        { who: 'berta', shot: 'close', mood: 'low', text: 'Porque el rey cerró los santuarios, uno detrás de otro. Este fue el primero. Era lo que la Brasa le pedía a cambio de su hija.' },
        { who: 'berta', shot: 'behind', text: 'Y ahora no la vigila nadie. Cada año sube un poco más.' }] }] },
    { who: 'berta', shot: 'side', mood: 'warm', text: 'Por el Ciervo hablaba Ena, la hija del rey. La crié yo. Era lista, muy terca, y no se callaba ni debajo del agua.' },
    { who: 'berta', beat: 0.6, shot: 'close', mood: 'sad', text: 'Se nos murió con once años, un invierno en que no quedaba leña. Su padre bajó con ella en brazos hasta la Brasa y le pidió que se la devolviera.' },
    { who: 'berta', shot: 'ahead', text: 'La Brasa guarda un poco de todo lo que quema. Puede devolverte la cara y la voz de alguien. Pero a la *persona* no. A la persona no la devuelve.' },
    { who: 'berta', there: true, at: 'crack', do: 'Point', shot: 'beyond', text: 'Es aquí. ¿Notas el calor en la cara? Es una grieta, y da al Umbral. Ahí dentro tiene encerrado al Ciervo.' },
    { who: 'berta', shot: 'two', text: 'Alguien tiene que entrar y aguantar hasta que la grieta se cierre. Entonces el Ciervo podrá salir contigo. Yo ya no estoy para esos trotes.', pick: [
      { text: 'Voy a entrar.', then: [{ who: 'berta', shot: 'close', mood: 'warm', text: 'Gracias. Fíjate bien dónde pisas, que allí el suelo se rompe. Y si te falta sitio, corre por las paredes.' }] },
      { text: '¿Y si no puedo?', then: [{ who: 'berta', shot: 'close', mood: 'warm', text: 'Pues sales, descansas y lo vuelves a intentar. Yo no me voy a mover de aquí.' }] }] },
  ],
  berta2: [
    { who: 'berta', go: 'stone', shot: 'two', mood: 'bright', text: '¿Hueles eso? ¡Es hierba! Doce años sin crecer nada aquí, y mira. Ven, siéntate conmigo.' },
    { who: 'ciervo', sit: true, beat: 0.7, text: 'Gracias por sacarme de allí. He visto a la niña. Lo que habla con su voz no es ella. Es la Brasa.' },
    { who: 'berta', beat: 1, shot: 'close', mood: 'sad', text: 'Ya lo sabía. Pero una siempre se guarda la duda, ¿verdad?', pick: [
      { text: 'Lo siento mucho.', then: [{ who: 'berta', mood: 'sad', text: 'Gracias, cariño. Han pasado doce años y todavía me quedo escuchando por si la oigo venir.' }] },
      { text: '¿Cómo era?', then: [{ who: 'berta', mood: 'warm', text: 'Preguntona. Le daba pena que el Ciervo durmiera al raso y le dejaba su manta. Todas las mañanas tenía que ir yo a buscarla.' }] }] },
    { who: 'berta', shot: 'two', mood: 'low', text: 'No quiero que eso de ahí abajo siga usando su voz. Pero para llegar hasta allí hay que dejar primero al rey sin nada.' },
    { who: 'berta', shot: 'over', text: 'El castillo vive de tres sitios: la madera del aserradero, el hierro de la mina y los barcos de Puerto Ámbar. Quítaselos y se quedará sin armas y sin hombres.' },
    { who: 'berta', shot: 'two', mood: 'warm', text: 'Ah, y el Ciervo te ha dejado un regalo. Cuando saltes, *mantén* el salto. Ya verás.' },
  ],
  ysolde: [
    { who: 'ysolde', shot: 'over', mood: 'stern', text: '¡Basta! Me rindo. Pero déjame hablar antes de hacer nada.' },
    { who: 'ysolde', shot: 'close', text: 'Soy Ysolde, la capataz. Ahí dentro hay cuarenta y un mineros, y soy yo quien les reparte la comida. Si me pasa algo, mañana no come nadie.', pick: [
      { text: 'Levántate. No voy a matarte.', then: [{ who: 'ysolde', mood: 'tired', text: 'Gracias. Uf. Dame un momento, que me has dejado molida.' }] },
      { text: 'Trabajabas para el rey.', then: [{ who: 'ysolde', mood: 'dry', text: 'Sí. Y volvería a hacerlo, si con eso comen los míos. Pero deja que te enseñe por qué.' }] }] },
    { who: 'ysolde', up: true, go: 'pit', shot: 'two', text: 'Ven, quiero que veas una cosa. Es ahí, en la bocamina.' },
    { who: 'ysolde', shot: 'ahead', text: 'Cuando el rey mandó la primera orden, ocho de mis picadores se negaron a bajar. Los mataron a los ocho, los levantaron con la ceniza y los pusieron de guardia en la entrada.' },
    { who: 'ysolde', shot: 'side', mood: 'low', text: 'Así que todas las mañanas, al entrar a trabajar, pasábamos por delante de ellos. Yo les daba los buenos días. Por su *nombre*, a los ocho.' },
    { who: 'ysolde', there: true, at: 'pit', beat: 0.5, shot: 'beyond', mood: 'sad', text: 'Hoy por fin han caído. Ya pueden descansar.' },
    { who: 'ysolde', shot: 'two', text: 'Yo solo quería que no hubiera un noveno. No sé si lo hice bien. ¿Qué vas a hacer conmigo?', pick: [
      { text: 'Sigue al mando, pero trabaja para ellos.', set: 'ysolde_libre', then: [{ who: 'ysolde', shot: 'close', mood: 'warm', text: 'Vale. Gracias. Pues lo primero que voy a hacer es ponerles ración entera. Ya verás como sacan bastante más hierro.' }] },
      { text: 'Que lo decidan los mineros.', set: 'ysolde_presa', then: [{ who: 'ysolde', shot: 'close', text: 'Me parece justo. Toma, las llaves del almacén. Y pregunta ahí dentro, que seguro que alguno quiere irse contigo.' }] }] },
    { who: 'ysolde', do: 'Reach', shot: 'over', text: 'Y llévate esto, que iba para el castillo. Se llama Trueno. De cerca no hay quien lo aguante. De lejos no sirve para nada, te aviso.' },
  ],
  corvo: [
    { who: 'corvo', shot: 'over', mood: 'urgent', text: '¡Vale, vale, me rindo! Ay. Me parece que me has roto algo. ¿Te importa si me siento?' },
    { who: 'corvo', up: true, go: 'quay', shot: 'two', mood: 'tired', text: 'Corvo, encantado. El puerto es mío. Bueno, *era* mío hasta hace un rato.' },
    { who: 'corvo', shot: 'ahead', text: 'Mis barcos recorren la costa recogiendo hombres para el rey, y él me paga por cabeza. Y los pescadores me pagan para que no me lleve a los suyos.', pick: [
      { text: 'O sea, que cobrabas de los dos.', then: [{ who: 'corvo', shot: 'side', mood: 'dry', text: 'Dicho así suena fatal. Pero sí. Cobraba de los dos.' }] },
      { text: '¿Y no te daba vergüenza?', then: [{ who: 'corvo', shot: 'side', mood: 'low', text: 'Al principio sí. Luego te acostumbras, que es lo peor. No te lo recomiendo.' }] }] },
    { who: 'corvo', sit: true, shot: 'two', mood: 'tired', text: 'Ay, qué gusto. Bueno, pues tú dirás. ¿Qué hacemos con los barcos?', pick: [
      { text: 'Los voy a quemar.', set: 'corvo_quema', then: [{ who: 'corvo', shot: 'close', text: 'Hombre... ¿Todos? ¿Ni uno pequeño? Vale, vale. Quémalos.' }, { who: 'corvo', shot: 'two', mood: 'dry', do: 'Shrug', text: 'Sin barcos, al rey le van a llegar muchos menos soldados. Y yo tendré que buscarme un trabajo honrado, con la edad que tengo.' }] },
      { text: 'Ahora trabajan para mí.', set: 'corvo_barcos', then: [{ who: 'corvo', shot: 'close', mood: 'bright', text: 'Eso ya me gusta más. ¿Y cuánto me llevo yo? ¿Un tercio? ¿Un cuarto? Bueno, por la cara que pones, nada.' }, { who: 'corvo', shot: 'two', text: 'Está bien. A partir de hoy llevarán pescado y sal, y el dinero será para tu gente. Pero un ron de vez en cuando me lo pagas.' }] }] },
    { who: 'corvo', shot: 'close', mood: 'low', text: 'Te voy a decir una cosa, y esta va gratis. Los soldados que mandan ahora del castillo ni beben, ni hablan, ni preguntan cuándo cobran. Antes por lo menos eran *personas*. Ten cuidado ahí arriba.' },
  ],
  tello: [
    { who: 'tello', go: 'gate', pace: 2.5, shot: 'two', mood: 'urgent', text: '¡Por fin! ¡Corre, ven, que tienes que ver esto!' },
    { who: 'tello', shot: 'ahead', mood: 'urgent', text: 'Vienen del castillo. He contado tres columnas. O cuatro, no sé, hay muchísimo polvo. ¡Y traen tambores!' },
    { who: 'tello', there: true, at: 'column', do: 'Point', shot: 'beyond', text: 'Allí, ¿los ves? En la segunda va Marcos, mi hermano. Le he gritado y ni me ha mirado.' },
    { who: 'oria', enter: 'oria', at: 'tello', shot: 'wide', mood: 'warm', text: 'No te oye, Tello. Es por la ceniza: no oyen, no se acuerdan de nadie. Pero Marcos sigue vivo, y a los vivos se les puede quitar.' },
    { who: 'oria', shot: 'close', mood: 'stern', text: 'Es casi todo lo que le queda al rey a este lado de la montaña. Si aguantamos hoy, el camino al castillo se queda sin soldados.' },
    { who: 'tello', shot: 'close', mood: 'low', text: '¿Y yo qué hago? No me digas que me esconda, por favor.', pick: [
      { text: 'Quédate en la fragua, a salvo.', set: 'tello_dentro', then: [{ who: 'tello', mood: 'sad', text: 'Jo. Vale. Pero si veis a mi hermano no le hagáis daño, ¿eh? Prométemelo.' }] },
      { text: 'Coge un arco y no te separes de mí.', set: 'tello_arco', then: [{ who: 'tello', mood: 'bright', text: '¿En serio? ¿De verdad? ¡Voy a por el arco! Ya verás, no te vas a arrepentir.' }] }] },
  ],
  noche: [
    { who: 'oria', go: 'hearth', shot: 'wide', mood: 'tired', text: 'Ven, siéntate un rato conmigo. Hoy te lo has ganado de sobra.' },
    { who: 'oria', sit: true, shot: 'two', mood: 'low', text: 'He estado recogiendo espadas del barro. Las conozco todas, porque las hice yo. Las voy a fundir y voy a hacer arados, que es lo que hace falta.' },
    { who: 'oria', shot: 'close', mood: 'warm', text: 'Y hemos encontrado a Marcos, el hermano de Tello. Está *vivo*. Blasa le ha limpiado la ceniza de la boca, y al rato ha dicho su nombre.' },
    { who: 'tello', enter: 'tello', shot: 'wide', mood: 'bright', text: '¡Se ha despertado! ¡Me ha preguntado qué hay de cenar!' },
    { who: 'oria', at: 'tello', shot: 'close', mood: 'bright', text: '¿Y qué haces aquí, alma de cántaro? ¡Corre, llévale algo!' },
    { who: 'lobo', leave: 'tello', beat: 1.4, text: 'Hoy habéis luchado como una manada. No lo voy a olvidar. Contad conmigo.' },
    { who: 'oria', shot: 'two', text: 'Queda el Paso del Cuervo, que es la única entrada al castillo. Lo guarda Hroald. Es un soldado de los de antes: no ha respirado ceniza y no ha faltado nunca a su palabra.', pick: [
      { text: '¿Lo conoces?', then: [{ who: 'oria', shot: 'close', mood: 'warm', text: 'Le hice su primera espada, cuando éramos jóvenes los dos. Es buena gente. Por eso preferiría que hablaras con él antes de sacar nada.' }] },
      { text: '¿Crees que nos dejará pasar?', then: [{ who: 'oria', shot: 'close', text: 'No creo. Le dio su palabra al rey. Pero es un hombre razonable, así que habla con él primero.' }] }] },
    { who: 'oria', shot: 'two', mood: 'warm', text: 'Y ahora descansa un poco, que mañana será otro día.' },
  ],
  hroald: [
    { who: 'hroald', shot: 'over', mood: 'stern', text: 'Alto, por favor. No des un paso más. Ya sé quién eres: en el castillo no se habla de otra cosa.' },
    { who: 'hroald', go: 'view', shot: 'two', text: 'Me llamo Hroald, y este paso es cosa mía. Antes de que esto se ponga feo, camina conmigo un momento. Solo hablar.' },
    { who: 'hroald', shot: 'ahead', mood: 'low', text: 'Hace veintitrés años que juré guardar este camino. El rey era otro hombre. Cenaba con la guardia, se sabía el nombre de nuestros hijos.', pick: [
      { text: '¿Y por qué sigues con él?', then: [{ who: 'hroald', shot: 'side', text: 'Porque le di mi palabra. Y porque, si me voy yo, pondrán aquí a uno de ceniza. Yo al menos dejo pasar a quien trae comida.' }] },
      { text: 'Ese hombre ya no existe.', then: [{ who: 'hroald', shot: 'side', mood: 'sad', text: 'Lo sé. Lo veo cada vez que subo. Pero si cada uno rompe su palabra cuando le viene mal, ¿qué nos queda?' }] }] },
    { who: 'hroald', there: true, at: 'valley', do: 'Point', shot: 'beyond', text: 'Mira, desde aquí se ve media isla. Cuando llegué, por la noche se contaban luces hasta en la costa. Anoche conté tres.' },
    { who: 'hroald', shot: 'two', mood: 'stern', text: 'No puedo abrirte el paso porque sí. Pero si me ganas, habré cumplido. Tú y yo, nadie más. Y mis hombres se van a casa, pase lo que pase.', pick: [
      { text: 'De acuerdo. Tú y yo.', set: 'hroald_duelo', then: [{ who: 'hroald', shot: 'close', mood: 'warm', text: 'Gracias. Que conste que no me voy a dejar ganar.' }] },
      { text: 'No tengo tiempo para esto. Aparta.', set: 'hroald_guerra', then: [{ who: 'hroald', shot: 'close', mood: 'stern', text: 'Ya. Me lo temía. Entonces tendrá que ser por las malas. ¡Guardia, a formar!' }] }] },
  ],
  hroald2: [
    { who: 'hroald', shot: 'over', mood: 'tired', text: 'Ya está. Has ganado. Dame la mano, anda.' },
    { who: 'hroald', up: true, shot: 'two', mood: 'stern', text: '¡Se acabó! ¡Dejadlos pasar y marchaos a casa!' },
    { who: 'hroald', shot: 'close', mood: 'tired', text: 'Veintitrés años... No sabía yo que esto pesara tanto.' },
    { who: 'hroald', do: 'Reach', shot: 'over', text: 'Toma, el Ojo de Cuervo. No hay foco que llegue más lejos. A mí ya me tiembla la mano.' },
    { who: 'cuervo', beat: 0.8, text: 'Lo he visto todo desde arriba, y yo no olvido nada. Contad conmigo.' },
    { who: 'hroald', shot: 'two', mood: 'low', text: 'Una cosa más. Cuando tengas delante al rey, vas a ver a un padre. Haz lo que tengas que hacer, pero *escúchalo* antes.' },
  ],
  hroald3: [
    { who: 'hroald', shot: 'over', mood: 'tired', text: 'Se acabó. Habéis ganado. Diles a los tuyos que paren, por favor.' },
    { who: 'hroald', up: true, do: 'Reach', shot: 'two', text: 'Llévate el Ojo de Cuervo, que está cargado. Y deja que mis hombres se vayan a casa. Tienen familia, y solo cumplían órdenes.' },
    { who: 'cuervo', beat: 0.8, text: 'Lo he visto todo desde arriba, y yo no olvido nada. Contad conmigo.' },
    { who: 'hroald', shot: 'close', mood: 'low', text: 'Cuando tengas delante al rey, vas a ver a un padre. Haz lo que tengas que hacer, pero *escúchalo* antes.' },
  ],
  aldric: [
    { who: 'aldric', shot: 'over', mood: 'tired', text: 'Espera. Por favor. No te lo pido por mí.' },
    { who: 'aldric', kneel: true, beat: 0.6, shot: 'two', mood: 'sad', text: 'Se llamaba Ena. Tenía once años. Me pasé tres días frotándole las manos y no hubo manera de calentárselas.' },
    { who: 'aldric', shot: 'close', mood: 'low', text: 'Cuando me dijeron que la Brasa podía devolvérmela, bajé sin pensarlo. ¿Qué habrías hecho tú?', pick: [
      { text: 'No lo sé. Quizá lo mismo.', then: [{ who: 'aldric', mood: 'warm', text: 'Gracias por decírmelo. Todo el mundo me dice que no.' }] },
      { text: 'Dejarla descansar.', then: [{ who: 'aldric', mood: 'sad', text: 'Sí. Eso me dijo Berta. Y no le he vuelto a hablar.' }] }] },
    { who: 'aldric', shot: 'over', mood: 'low', text: 'Sé que no es mi hija. Lo supe la primera noche. Se puso a cantar su canción y se equivocó en la letra. Ena no se equivocaba *nunca*.' },
    { who: 'aldric', if: 'casa', shot: 'close', text: 'Tú sabes algo. Te lo veo en la cara. Dímelo, por favor, que hace años que nadie me dice la verdad.', pick: [
      { text: 'Ena mandó su leña a Aliso.', set: 'lena_dicha', then: [{ who: 'aldric', beat: 0.8, text: '¿Los diez haces? Me dijeron que se habían perdido por el camino.' }, { who: 'aldric', beat: 1.2, mood: 'sad', text: 'Doce años buscando a quién echarle la culpa. Y fue ella, para que otros no pasaran frío. Era así, ¿sabes? Era exactamente así.' }] },
      { text: 'No es nada.', set: 'lena_callada', then: [{ who: 'aldric', mood: 'tired', text: 'Ya. Bueno. Si es algo malo, mejor así.' }] }] },
    { who: 'aldric', shot: 'two', text: 'La entrada está al pie de la torre. Llevo doce años sin moverme de aquí, porque si me alejo, la Brasa sale. Y si sale, no va a quedar nadie en la isla.', pick: [
      { text: 'Voy a bajar.', then: [{ who: 'aldric', shot: 'close', mood: 'low', text: 'Llámala por su nombre. A lo mejor queda algo de ella ahí dentro, y siempre le gustó que la llamaran.' }] },
      { text: 'Baja conmigo.', then: [{ who: 'aldric', shot: 'close', mood: 'sad', text: 'No puedo. Si me levanto de aquí, se escapa. Baja tú, y llámala por su nombre. Siempre le gustó que la llamaran.' }] }] },
  ],
  final: [
    { who: 'ena', shot: 'over', mood: 'low', text: 'Ya no quema. ¿Has sido tú?' },
    { who: 'ena', shot: 'close', mood: 'low', text: 'Me acuerdo del frío. Y de mi padre llorando. Después había alguien hablando con mi voz, y yo no podía decir nada.' },
    { who: 'ena', go: 'brink', shot: 'two', mood: 'warm', text: '¿Te sientas un rato conmigo? Hace muchísimo que no hablo con nadie.' },
    { who: 'ena', sit: true, shot: 'two', text: '¿Mi padre está bien?', pick: [
      { text: 'Te echa mucho de menos.', then: [{ who: 'ena', shot: 'close', mood: 'warm', text: 'Yo a él también. Dile que ya no tengo frío, que eso le preocupaba mucho.' }] },
      { text: 'Está muy cansado.', then: [{ who: 'ena', shot: 'close', mood: 'low', text: 'Es que no duerme. Cuando me ponía mala tampoco dormía. Dile que ya no tengo frío.' }] }] },
    { who: 'ena', if: 'casa', shot: 'two', text: '¿Llegó la leña a Aliso? La mandé con Anselmo y le dije que no se lo contara a nadie. Es que allí había niños pequeños.', pick: [
      { text: 'Llegó. Pasaron el invierno.', then: [{ who: 'ena', shot: 'close', mood: 'bright', text: '¡Qué bien! Menos mal. Pues entonces no me arrepiento.' }] },
      { text: 'Una de esas niñas se llama Nela.', then: [{ who: 'ena', shot: 'close', mood: 'bright', text: '¿Y cuántos años tiene ahora? Casi como yo... Qué raro. Dile hola de mi parte.' }] }] },
    { who: 'ena', if: 'lena_dicha', shot: 'over', mood: 'warm', text: 'Se lo contaste a mi padre, ¿verdad? Lo he notado. Ha dejado de dar vueltas por la noche.' },
    { who: 'ena', if: 'lena_callada', shot: 'over', mood: 'low', text: 'Mi padre sigue dando vueltas por la noche. Alguien tendría que contarle lo de la leña.' },
    { who: 'ciervo', beat: 0.9, text: 'Podemos acabar con esto de dos maneras. Si nos prestas tu voz, como hacía Ena, la Brasa volverá a dormirse. Tendrás que cuidarla mientras vivas, y después lo hará otra persona.' },
    { who: 'bestia', text: 'O puedes apagarla del todo. No volverá a hacer daño a nadie. Pero nosotros vivimos de ese fuego, así que nos iremos con él.' },
    { who: 'ena', shot: 'close', mood: 'warm', text: 'Yo no sé cuál es mejor. Decide tú, ¿vale? Yo solo quiero dormir.', pick: [
      { text: 'Dormir la Brasa y prestar mi voz.', set: 'dormir', then: [{ who: 'ena', shot: 'two', mood: 'warm', text: 'Gracias. Si alguna vez se pone nerviosa, cántale algo. A mí me funcionaba.' }] },
      { text: 'Apagar la Brasa para siempre.', set: 'apagar', then: [{ who: 'bestia', text: 'Me parece bien. Ha sido un honor hablar contigo.' }] }] },
  ],
};

/** Small talk once the business is done, by how far the story has gone. */
export const CHAT: Partial<Record<Who, Array<[from: string, lines: Line[]]>>> = {
  maren: [
    ['aliso', [{ who: 'maren', text: 'El camino sale de ahí mismo. Yo me quedo arreglando la barca. Sí, ya sé que no va a servir de nada.' }]],
    ['santuario', [{ who: 'maren', text: '¿Has visto a Oria? ¿Te ha dicho algo de mí?' }, { who: 'maren', beat: 0.6, shot: 'close', mood: 'warm', text: '¿Que vaya a cenar? ¿Eso ha dicho? Madre mía. No tengo ni qué ponerme.' }]],
    ['tello', [{ who: 'maren', mood: 'low', text: 'La niña del rey estaba muy enferma, y Oria me mandó a buscar a un médico al continente. Esperé tres días a que me recibiera y volví sin él.' }, { who: 'maren', shot: 'close', mood: 'sad', text: 'Cuando llegué ya la habían enterrado. O eso creíamos todos.' }]],
    ['libre', [{ who: 'maren', mood: 'bright', text: 'Ayer salí a remar y pasé el cabo. ¡Lo pasé! Me dio tanto miedo que di la vuelta y me vine a cenar con Oria.' }]],
  ],
  oria: [
    ['obras', [{ who: 'oria', text: 'Pon los muros bien juntos. Si queda un hueco por el que quepa una persona, por ahí van a entrar.' }]],
    ['santuario', [{ who: 'oria', text: 'Enséñame esos focos, a ver qué les puedo hacer. Si traes esquirlas, mejor.' }]],
    ['molino', [{ who: 'oria', text: '¿Te va bien Enjambre? Déjame echarle un ojo, que a veces se calienta.' }]],
    ['paso', [{ who: 'oria', mood: 'tired', text: 'Cuando acabe todo esto voy a hacer arados. No quiero volver a ver una espada en mi vida.' }]],
    ['libre', [{ who: 'oria', mood: 'bright', text: 'Hoy he terminado el primer arado. Me ha salido un poco torcido y me da igual. Estoy contentísima.' }]],
  ],
  tello: [
    ['obras', [{ who: 'tello', text: 'He traído los clavos. Había más, pero pesaban un montón. Oye, ¿me dejas probar Enjambre?' }, { who: 'tello', beat: 0.5, mood: 'dry', text: 'Vale, vale. Solo preguntaba.' }]],
    ['molino', [{ who: 'tello', text: '¿Es verdad que en el Umbral se puede correr por las paredes? Yo lo he intentado en la fragua y me he dado un golpe tremendo.' }]],
    ['paso', [{ who: 'tello', mood: 'warm', text: 'Marcos duerme casi todo el día. Blasa dice que es normal. Me siento con él y le cuento cosas, para que se vaya acordando.' }]],
    ['libre', [{ who: 'tello', mood: 'bright', text: 'Marcos me está enseñando a disparar. Dice que apunto bien. ¡Te lo dije!' }]],
  ],
  berta: [
    ['grieta', [{ who: 'berta', text: 'La grieta está ahí, al lado del altar. Acércate hasta que notes el calor.' }]],
    ['molino', [{ who: 'berta', mood: 'warm', text: 'Esta mañana ha venido una cierva y me ha olido las manos. Me he pasado un buen rato llorando como una tonta.' }]],
    ['trono', [{ who: 'berta', mood: 'sad', text: 'Si queda algo de mi niña ahí abajo, dile que Berta se acuerda de ella todos los días.' }]],
    ['libre', [{ who: 'berta', mood: 'warm', text: 'Ya no se la oye. Por primera vez en doce años hay silencio de verdad. ¿Te quedas un rato conmigo?' }]],
  ],
  ysolde: [['puerto', [{ who: 'ysolde', text: 'Desde que hay ración entera sacan más hierro que nunca. Y han arreglado el techo del barracón sin que se lo pidiera nadie.' }]]],
  corvo: [['tello', [{ who: 'corvo', text: 'Hoy he ayudado a una señora a llevar un cubo de agua. Me ha dado las gracias y todo. ¿Esto lo hacéis todos los días?' }]]],
};

/** Said in passing, without stopping the game. */
export const WHISPER = {
  llega: ['bestia', 'No me tengas miedo. Soy de aquí, y estoy de tu parte.'], brann: ['bestia', 'Ese hombre llevaba seis años robando a esta gente. Ya no robará más.'], asalto: ['bestia', 'Se han ido. En el bosque hay un santuario, y allí vive alguien que puede explicártelo todo.'], ciervo: ['ciervo', 'Gracias. Hacía mucho que no veía el sol.'], coloso: ['oso', 'El Coloso era mi guardián, y el rey lo puso contra mí. Llévate mi rugido, y cuenta conmigo.'], molino: ['ciervo', 'Han parado las sierras. Por fin se vuelve a oír el bosque.'],
  columna1: ['oria', '¡Ahí viene la primera! ¡Por el camino!'], columna2: ['tello', '¡La segunda! ¡En esa viene Marcos! ¡No le hagáis daño!'], columna3: ['oria', '¡Es la última! ¡Aguantad, que ya casi está!'], puerta: ['cuervo', 'La puerta ha caído. El rey te espera delante de la torre.'], umbral: ['ciervo', 'No te quedes mucho tiempo en el mismo sitio, que el suelo se rompe. Estoy cerca. Aguanta.'], abajo: ['ena', '¿Quién eres? Padre dijo que aquí no podía bajar nadie.'],
} satisfies Record<string, [Who, string]>;

export interface Act { act: string; title: string; text: string }
export const ACTS: Act[] = [
  { act: 'Prólogo', title: 'La marea', text: 'Nadie ha conseguido salir de Vorna en nueve años. Esta noche, un temporal ha estrellado tu barco contra sus rocas.' },
  { act: 'Acto I', title: 'Las voces', text: 'Aliso vuelve a ser libre, pero el rey no tardará en mandar soldados. En el bosque, una mujer ciega conoce la historia completa.' },
  { act: 'Acto II', title: 'Hierro y sal', text: 'El rey necesita madera, hierro para sus espadas y barcos que le traigan más hombres. Sin eso, el castillo no aguantará el invierno.' },
  { act: 'Acto III', title: 'El juramento', text: 'Aldric se ha quedado sin madera, sin hierro y sin barcos. Ha mandado contra Aliso casi todos los soldados que tiene.' },
  { act: 'Acto IV', title: 'Corona de Ceniza', text: 'El paso está abierto. Detrás de la última puerta hay un rey que lleva doce años sin salir de su castillo.' },
  { act: 'Epílogo', title: 'La Brasa', text: 'Debajo de la torre hay una escalera de ciento doce peldaños. Al final está el fuego con el que empezó todo.' },
];
export const ENDINGS: Record<'dormir' | 'apagar', Act> = {
  dormir: { act: 'La Brasa duerme', title: 'La nueva voz', text: 'La ceniza se desprende de los soldados y muchos vuelven a casa. Tú te quedas en Vorna. A veces el Ciervo habla por tu boca, y en Aliso ya nadie se asusta.' },
  apagar: { act: 'La Brasa se apaga', title: 'Una isla como las demás', text: 'La ceniza se desprende de los soldados y muchos vuelven a casa. Las Bestias ya no contestan. Al día siguiente, por primera vez en nueve años, un barco dobla el cabo y sigue adelante.' },
};
/** What becomes of Aldric, if he was told about the firewood. */
export const WOODCUTTER = 'Algunas mañanas aparece leña cortada en las puertas de quienes no pueden ir a buscarla. La deja Aldric, y no se lo cuenta a nadie.';
/** What the journal and the corner of the screen say of each step. */
export interface StepText { act: number; title: string; hint: string; note: string }
export const STEPS = {
  maren: { act: 0, title: 'Habla con la barquera', hint: 'Está junto a la hoguera, en la playa', note: 'Mi barco se ha hundido. Una barquera, Maren, me ha sacado del agua y me ha contado dónde estoy.' },
  dianas: { act: 0, title: 'Derriba los tres espantapájaros', hint: COARSE ? 'Toca la mira para apuntar' : 'Apunta con el botón derecho', note: 'Maren me ha dado un foco, Colmillo, y me ha enseñado a usarlo.' },
  maren2: { act: 0, title: 'Vuelve con Maren', hint: 'Te espera en la playa', note: 'Tengo que ir a Aliso y buscar a Oria, la herrera.' },
  aliso: { act: 0, title: 'Libera Aliso', hint: 'Sigue el camino tierra adentro', note: 'He echado de Aliso a Brann, el recaudador del rey.' },
  oria: { act: 1, title: 'Habla con Oria', hint: 'La herrera está en la plaza de Aliso', note: 'Oria me ha dado la Garra y Enjambre, y me ha contado lo que le pasó al rey.' },
  obras: { act: 1, title: 'Levanta tres defensas en Aliso', hint: COARSE ? 'Toca la casa para construir' : 'Pulsa Z para construir', note: 'Hemos levantado las primeras defensas del pueblo.' },
  asalto: { act: 1, title: 'Rechaza el asalto a Aliso', hint: 'Vienen por el camino', note: 'El rey ha intentado recuperar Aliso, y no ha podido.' },
  santuario: { act: 1, title: 'Despeja el Santuario del Ciervo', hint: 'Una manada de lobos se ha instalado allí', note: 'He echado a los lobos del santuario.' },
  berta: { act: 1, title: 'Habla con la guardesa', hint: 'Está junto al altar', note: 'Berta crió a la hija del rey. Me ha explicado qué es la Brasa y quiénes son las Bestias.' },
  grieta: { act: 1, title: 'Entra en la grieta', hint: 'Está abierta junto al altar', note: 'He entrado en el Umbral y he sacado de allí al Ciervo.' },
  berta2: { act: 1, title: 'Vuelve con Berta', hint: 'Te espera junto al altar', note: 'Para llegar hasta el rey hay que quitarle la madera, el hierro y los barcos.' },
  molino: { act: 2, title: 'Toma el aserradero', hint: 'De allí sale la madera del castillo', note: 'El aserradero ya no trabaja para el rey.' },
  mina: { act: 2, title: 'Toma la mina de hierro', hint: 'La dirige Ysolde Manoférrea', note: 'La mina es libre. Ysolde obedecía al rey para que los mineros pudieran comer.' },
  puerto: { act: 2, title: 'Libera Puerto Ámbar', hint: 'Cruza el puente de piedra', note: 'Corvo ya no lleva hombres al rey.' },
  coloso: { act: 2, title: 'Vence al Coloso', hint: 'Duerme en el círculo de piedras', note: 'El Coloso guardaba al Oso. Ahora el Oso está con nosotros.' },
  tello: { act: 3, title: 'Vuelve a Aliso', hint: 'Tello te está buscando', note: 'Tres columnas de soldados bajan del castillo. El hermano de Tello va en una de ellas.' },
  columnas: { act: 3, title: 'Defiende Aliso', hint: 'Llegan tres columnas de soldados', note: 'Hemos resistido. Al rey casi no le quedan soldados a este lado de la montaña.' },
  noche: { act: 3, title: 'Habla con Oria', hint: 'Está en la plaza', note: 'Marcos, el hermano de Tello, se está recuperando. Oria quiere que hable con Hroald antes de pelear.' },
  hroald: { act: 3, title: 'Ve al Paso del Cuervo', hint: 'El capitán te espera en el camino', note: 'He hablado con Hroald, el capitán del paso.' },
  paso: { act: 3, title: 'Abre el Paso del Cuervo', hint: 'Es la única entrada al castillo', note: 'El paso está abierto.' },
  puerta: { act: 4, title: 'Rompe la puerta de Corona de Ceniza', hint: 'Tus focos y tus tropas pueden dañarla', note: 'Hemos entrado en el castillo.' },
  aldric: { act: 4, title: 'Derrota a Aldric', hint: 'Está delante de la torre', note: 'Aldric sabe que lo que subió de la Brasa no es su hija. No ha sido capaz de dejarla marchar.' },
  trono: { act: 5, title: 'Baja a la Brasa', hint: 'La entrada está al pie de la torre', note: 'He bajado hasta la Brasa y he hablado con Ena.' },
  libre: { act: 5, title: '', hint: '', note: 'Todo ha terminado. La isla sigue aquí, y yo también.' },
} satisfies Record<string, StepText>;
export type StepId = keyof typeof STEPS;
export const ORDER = Object.keys(STEPS) as StepId[];

export const VOICES: Array<{ id: 'lobo' | 'oso' | 'cuervo' | 'ciervo'; name: string; text: string }> = [
  { id: 'lobo', name: 'El Lobo', text: 'Lucha con la manada: tus tropas pegan más fuerte cuando estás cerca.' }, { id: 'oso', name: 'El Oso', text: 'Te da su aguante: resistes más golpes antes de caer.' }, { id: 'cuervo', name: 'El Cuervo', text: 'Te presta su vista: consigues más golpes críticos.' }, { id: 'ciervo', name: 'El Ciervo', text: 'Te sostiene en el aire: mantén el salto para planear.' },
];

export interface Echo { title: string; text: string; place: string; zone: string }
export const ECHOES: Echo[] = [
  { zone: 'landing', place: 'Playa del Desembarco', title: 'La carta', text: 'Hace doce años, Maren cruzó el mar con una carta para un médico. La hija del rey estaba enferma. Volvió sola.' },
  { zone: 'aliso', place: 'Un tejado de Aliso', title: 'El tributo', text: 'Un año de mala cosecha, el rey devolvió la mitad del grano. Lo trajo él mismo en un carro. Un bebé llamado Tello le vomitó en la capa, y el rey se echó a reír.' },
  { zone: 'shrine', place: 'Santuario del Ciervo', title: 'La trenza', text: 'Ena no paraba quieta mientras la peinaban. Berta le contaba un cuento por cada vuelta de la trenza, y así conseguía llegar hasta el final.' },
  { zone: 'mill', place: 'Aserradero del Norte Viejo', title: 'La leña', text: 'Aquel año nevó en octubre y la leña se acabó enseguida. La última carga era para el castillo. Ena pidió que la de su cuarto la llevaran a Aliso.' },
  { zone: 'mine', place: 'Mina de Hierro', title: 'La primera espada', text: 'Oria le preguntó al rey para qué quería mil espadas, si no había ninguna guerra. Aldric no contestó. Le pagó por adelantado.' },
  { zone: 'bridge', place: 'Puente de piedra', title: 'La canción', text: 'Ena cruzaba el puente cantando, y en Aliso dejaban de trabajar para oírla. Era una canción sobre un ciervo que esperaba la primavera.' },
  { zone: 'circle', place: 'Círculo del Coloso', title: 'Piedra', text: 'Ena le puso nombre al Coloso: lo llamaba Piedra. Le hablaba cada vez que venía. Una tarde, el Coloso movió la cabeza para oírla mejor.' },
  { zone: 'port', place: 'Puerto Ámbar', title: 'El pasaje', text: 'La noche del temporal, Corvo le cobró a Maren el doble por llevarla al continente. No le preguntó por qué tenía tanta prisa. Se enteró después.' },
  { zone: 'watch', place: 'Paso del Cuervo', title: 'El panecillo', text: 'Ena se escapaba del castillo con una cesta de pan para la gente del bosque. Hroald la dejaba pasar y miraba hacia otro lado. Un día encontró un panecillo dentro de su casco.' },
  { zone: 'peak', place: 'La cima más alta', title: 'El pacto', text: 'Hay cuatro huellas marcadas en la roca: lobo, oso, cuervo y ciervo. En medio está la de una mano. Es de la primera persona que les prestó la voz.' },
  { zone: 'castle', place: 'Una torre del castillo', title: 'Once velas', text: 'En su último cumpleaños, Ena tosía demasiado para soplar las velas. Las apagó su padre, una por una, y le dijo que el deseo valía igual.' },
  { zone: 'keep', place: 'La torre del homenaje', title: 'La primera noche', text: 'La niña que había subido de la Brasa dijo que tenía frío. Aldric encendió la chimenea. Luego encendió todas las del castillo. Ella seguía diciendo que tenía frío.' },
];
