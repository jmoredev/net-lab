/**
 * Context help for every concept that carries didactic value (S5), in both languages.
 *
 * `term` is the concept as the specification names it and `analogy` is the image of the table
 * of D72 in `odd/tasks/cobertura-wifi.md`, so the student always meets the technical name first
 * and the everyday picture second (D15). Every entry tells the same story —the postal parcels,
 * their post offices, mailboxes and couriers— because one single theme is what makes the
 * differences between the concepts easy to compare (S99). `explanation` states the fact in one
 * accessible sentence; for NAT it is the wording proposed in S30, and the two bands and the
 * repeater carry their `pros` and their `cons` (D73).
 *
 * The Spanish side is the text as it was written; the English side says the same thing with the
 * same didactic intent and does not copy the Spanish syntax (S42, T5).
 */
import { WALL_LOSS } from '../domain/coverage';
import type { Lang } from '../i18n/types';

/**
 * What one wall takes from a band, as the text reads it (D106): the number comes from
 * `WALL_LOSS`, never from a literal of this file, so the sentence of the «?» and the reach of
 * the polygon of D105 can never say different things.
 */
function lossPercent(band: '2.4' | '5', lang: Lang): string {
  const percent = Math.round(WALL_LOSS[band] * 100);
  return lang === 'es' ? `${percent} %` : `${percent}%`;
}

export type AnalogyKey =
  | 'router'
  | 'switch'
  | 'internet'
  | 'ip'
  | 'mac'
  | 'gateway'
  | 'wifi'
  | 'band24'
  | 'band5'
  | 'coverage'
  | 'repeater'
  | 'dhcp'
  | 'manualIp'
  | 'subnet'
  | 'cable'
  | 'wan'
  | 'lan'
  | 'nat';

export interface Analogy {
  term: string;
  explanation: string;
  analogy: string;
  /** What the concept brings, when it brings something worth listing (D73). */
  pros?: string[];
  /** What it costs, when it costs something worth listing (D73). */
  cons?: string[];
}

/**
 * Every concept, in the order the dictionary of D57 reads them: the three devices of the lab
 * first, then the WiFi and the two bands, the coverage and the repeater (D74), then the
 * addressing ideas, then the two ways of connecting and the bits of the router that explain
 * both. It is the order of the table above, written down once so a list built from it never
 * depends on the insertion order of an object by accident.
 */
export const ANALOGY_KEYS: readonly AnalogyKey[] = [
  'router',
  'switch',
  'internet',
  'ip',
  'mac',
  'gateway',
  'wifi',
  'band24',
  'band5',
  'coverage',
  'repeater',
  'dhcp',
  'manualIp',
  'subnet',
  'cable',
  'wan',
  'lan',
  'nat',
];

export const ANALOGIES: Record<Lang, Record<AnalogyKey, Analogy>> = {
  es: {
    router: {
      term: 'Router',
      explanation: 'Es el equipo que reparte las direcciones de la red local y por el que sale todo el tráfico hacia Internet.',
      analogy:
        'Es la oficina de correos local del barrio: todo lo que sale de casa hacia fuera pasa por ella y ella sabe cómo llegar a otras ciudades. También te asigna tu número de buzón.',
    },
    switch: {
      term: 'Switch',
      explanation: 'Conecta por cable varios equipos de la misma red local y no reparte direcciones IP.',
      analogy:
        'Es un cartero del barrio que lleva paquetes de casa en casa sin pasar por la oficina. Por eso no necesita un número de buzón propio.',
    },
    internet: {
      term: 'Internet',
      explanation: 'Es la red pública a la que el router se conecta por su puerto WAN.',
      analogy:
        'Es la red de oficinas centrales e internacionales: se pasan paquetes entre ciudades y países, y cada oficina tiene su dirección para recibirlos.',
    },
    ip: {
      term: 'Dirección IP',
      explanation: 'Es la dirección que identifica a un dispositivo dentro de la red, y cambia si cambia la red.',
      analogy:
        'Es la dirección escrita en el paquete: así saben dónde entregarlo, y si te mudas de barrio, cambia.',
    },
    mac: {
      term: 'Dirección MAC',
      explanation: 'Es la dirección fija que trae de fábrica la tarjeta de red de cada dispositivo y no depende de dónde esté.',
      analogy:
        'Es el DNI del destinatario del paquete: viene de fábrica, no cambia aunque te mudes y no dice dónde vives.',
    },
    gateway: {
      term: 'Puerta de enlace',
      explanation: 'Es la dirección del router dentro de la red local: todo lo que va hacia fuera pasa por ella.',
      analogy:
        'Es la dirección de tu oficina local: todo lo que va fuera del barrio se deja allí. Si no sabes cuál es, se lo preguntas al router.',
    },
    wifi: {
      term: 'WiFi',
      explanation: 'Es la conexión inalámbrica a la red del router: funciona sin cable y solo dentro de su alcance.',
      analogy:
        'Son los mensajeros que salen de la oficina a repartir: no tienen camino propio y solo llegan hasta cierta distancia. Si la oficina deja de enviarlos, nadie recibe nada.',
    },
    band24: {
      term: 'Banda de 2,4 GHz',
      explanation:
        'Es una de las dos bandas del WiFi: llega más lejos y atraviesa mejor las paredes, pero es más lenta y está más saturada.',
      analogy:
        'Son los mensajeros en bicicleta: llegan más lejos y pasan mejor entre edificios, pero van más despacio y comparten calle con mucho tráfico.',
      pros: [
        'Llega más lejos que la banda de 5 GHz.',
        `Atraviesa mejor las paredes: cada pared le resta un ${lossPercent('2.4', 'es')} del alcance.`,
      ],
      cons: [
        'Es más lenta.',
        'Está más saturada: la comparten los vecinos, el microondas y el Bluetooth.',
      ],
    },
    band5: {
      term: 'Banda de 5 GHz',
      explanation:
        'Es la otra banda del WiFi: es más rápida y está menos saturada, pero llega menos lejos y atraviesa peor las paredes.',
      analogy:
        'Son los mensajeros en moto: van más rápido y tienen la calle más libre, pero tienen menos autonomía y peor paso entre edificios.',
      pros: ['Es más rápida.', 'Está menos saturada: la usan menos vecinos y menos aparatos.'],
      cons: [
        'Llega menos lejos que la banda de 2,4 GHz.',
        `Atraviesa peor las paredes: cada pared le resta un ${lossPercent('5', 'es')} del alcance, más que en 2,4 GHz.`,
      ],
    },
    coverage: {
      term: 'Cobertura WiFi',
      explanation:
        'Es la zona en la que un dispositivo puede unirse al WiFi del router o de un repetidor; con 5 GHz es más pequeña que con 2,4 GHz.',
      analogy:
        'Es la zona de reparto de la oficina: dentro de ella los mensajeros llegan a tu casa, y fuera no hay quien te traiga nada.',
    },
    repeater: {
      term: 'Repetidor WiFi',
      explanation:
        'Es un equipo que recibe la WiFi del router y la vuelve a emitir más lejos, en la misma red; no reparte direcciones IP, eso lo sigue haciendo el router.',
      analogy:
        'Es un punto de recogida a medio camino: recibe los paquetes de la oficina y los reparte más lejos, pero no asigna buzones, eso sigue siendo cosa de la oficina.',
      pros: [
        'Alarga la cobertura del router sin cables nuevos.',
        'Los equipos siguen en la misma red y no hay nada que configurar.',
      ],
      cons: [
        'Cada paquete viaja dos veces, así que la conexión puede ir más lenta.',
        'Si el repetidor recibe del router en 2,4 GHz, aunque tú te conectes a él en 5 GHz no irás más rápido que esa conexión: si al punto de recogida los paquetes le llegan en bici, repartirlos luego en moto no hace que lleguen antes.',
        'Hay que colocarlo dentro de la cobertura del router.',
      ],
    },
    dhcp: {
      term: 'DHCP',
      explanation: 'Es el servicio del router que asigna automáticamente una dirección IP libre a cada dispositivo que se conecta.',
      analogy:
        'La oficina te asigna un número de buzón libre al llegar y lo apunta en su registro, así que no tienes que elegirlo tú.',
    },
    manualIp: {
      term: 'IP manual',
      explanation: 'Es escribir la dirección IP a mano en el dispositivo en lugar de recibirla del DHCP.',
      analogy:
        'Es pintar tú mismo el número en tu buzón: si ya está ocupado hay conflicto, y si el número no existe en ese barrio, no hay dónde dejar los paquetes.',
    },
    subnet: {
      term: 'Subred /24',
      explanation: 'Es el grupo de direcciones que comparten los tres primeros números, como 192.168.1.x, y que se hablan sin salir a Internet.',
      analogy:
        'Es el código postal del barrio que usa la oficina de correos: las casas con el mismo código (192.168.1.x) se hablan sin salir a otra ciudad.',
    },
    cable: {
      term: 'Cable frente a WiFi',
      explanation: 'El cable es la conexión física por el puerto Ethernet; la WiFi es la conexión inalámbrica compartida.',
      analogy:
        'Es una cinta transportadora propia hasta la oficina, frente a compartir los mensajeros con todo el barrio: la cinta es solo tuya, los mensajeros van para todos.',
    },
    wan: {
      term: 'Puerto WAN',
      explanation: 'Es el puerto del router que da a Internet, separado de los puertos de la red local.',
      analogy:
        'Es el muelle de carga de la oficina: por ahí salen los camiones hacia la central, y está separado de las ventanillas del barrio.',
    },
    lan: {
      term: 'Puertos LAN',
      explanation: 'Son los puertos del router para la red local: cada cable ocupa uno y el router tiene cuatro.',
      analogy:
        'Son las ventanillas de la oficina para el barrio: cada cable ocupa una, y si están las cuatro ocupadas no entra nadie más.',
    },
    nat: {
      term: 'NAT',
      explanation:
        'Los dispositivos de casa usan direcciones privadas y el router sale a Internet con una sola dirección pública. Cuando la respuesta vuelve, el router sabe a qué dispositivo entregarla.',
      analogy:
        'La oficina reenvía los paquetes con su propio remite y, con su registro, sabe a qué casa devolver la respuesta: hacia fuera todos llevan la dirección de la oficina, no la de cada casa.',
    },
  },
  en: {
    router: {
      term: 'Router',
      explanation: 'It is the box that hands out the addresses of the local network, and all traffic to the Internet leaves through it.',
      analogy:
        'It is the local post office of the neighbourhood: everything leaving your home on its way out goes through it, and it knows the way to other cities. It also gives you your mailbox number.',
    },
    switch: {
      term: 'Switch',
      explanation: 'It connects several devices of the same local network by cable, and it does not hand out IP addresses.',
      analogy:
        'It is a neighbourhood courier who carries parcels from house to house without going through the post office, so it needs no mailbox number of its own.',
    },
    internet: {
      term: 'Internet',
      explanation: 'It is the public network the router plugs into through its WAN port.',
      analogy:
        'It is the network of central and international post offices: they pass parcels to each other between cities and countries, and every office has its address to receive them.',
    },
    ip: {
      term: 'IP address',
      explanation: 'It is the address that identifies a device inside the network, and it changes when the network changes.',
      analogy:
        'It is the address written on the parcel: that is how they know where to deliver it, and it changes when you move to another neighbourhood.',
    },
    mac: {
      term: 'MAC address',
      explanation: 'It is the fixed address the network card of every device brings from the factory, and it does not depend on where the device is.',
      analogy:
        'It is the ID card of the parcel addressee: it comes from the factory, it never changes when you move and it does not say where you live.',
    },
    gateway: {
      term: 'Gateway',
      explanation: 'It is the router address inside the local network: everything going outwards leaves through it.',
      analogy:
        'It is the address of your local post office: anything leaving the neighbourhood is dropped off there. If you do not know it, you ask the router.',
    },
    wifi: {
      term: 'WiFi',
      explanation: 'It is the wireless connection to the router network: no cable, and only within range.',
      analogy:
        'They are the couriers who leave the post office to deliver: they have no track of their own and they only get so far. If the office stops sending them, nobody receives anything.',
    },
    band24: {
      term: '2.4 GHz band',
      explanation:
        'It is one of the two WiFi bands: it reaches farther and gets through walls better, but it is slower and more crowded.',
      analogy:
        'They are the couriers on bicycles: they get farther and pass between buildings better, but they ride more slowly and share the street with a lot of traffic.',
      pros: [
        'It reaches farther than the 5 GHz band.',
        `It gets through walls better: every wall takes ${lossPercent('2.4', 'en')} of its reach away.`,
      ],
      cons: ['It is slower.', 'It is more crowded: neighbours, microwaves and Bluetooth share it.'],
    },
    band5: {
      term: '5 GHz band',
      explanation:
        'It is the other WiFi band: it is faster and less crowded, but it reaches less far and gets through walls worse.',
      analogy:
        'They are the couriers on motorbikes: they go faster and the street is freer, but they get less far and pass between buildings worse.',
      pros: ['It is faster.', 'It is less crowded: fewer neighbours and fewer devices use it.'],
      cons: [
        'It reaches less far than the 2.4 GHz band.',
        `It gets through walls worse: every wall takes ${lossPercent('5', 'en')} of its reach away, more than on 2.4 GHz.`,
      ],
    },
    coverage: {
      term: 'WiFi coverage',
      explanation:
        'It is the area where a device can join the WiFi of the router or of a repeater; with 5 GHz it is smaller than with 2.4 GHz.',
      analogy:
        'It is the delivery area of the post office: inside it the couriers reach your home, and outside there is nobody to bring you anything.',
    },
    repeater: {
      term: 'WiFi repeater',
      explanation:
        'It is a device that receives the WiFi of the router and sends it out again farther, on the same network; it does not hand out IP addresses, the router still does that.',
      analogy:
        'It is a collection point halfway: it receives the parcels of the post office and delivers them farther, but it does not assign mailboxes, that is still the job of the post office.',
      pros: [
        'It stretches the coverage of the router without new cables.',
        'Devices stay on the same network and there is nothing to set up.',
      ],
      cons: [
        'Every parcel travels twice, so the connection can be slower.',
        'If the repeater hears the router on 2.4 GHz, joining it on 5 GHz will not make you any faster than that link: parcels that reach the pick-up point by bike do not arrive sooner because they leave it by motorbike.',
        'It has to be placed inside the coverage of the router.',
      ],
    },
    dhcp: {
      term: 'DHCP',
      explanation: 'It is the router service that automatically gives a free IP address to every device that joins.',
      analogy:
        'The post office gives you a free mailbox number when you arrive and writes it down in its records, so you do not have to choose it yourself.',
    },
    manualIp: {
      term: 'Manual IP',
      explanation: 'It means typing the IP address on the device yourself instead of receiving it from DHCP.',
      analogy:
        'It is painting the number on your own mailbox: if it is already taken there is a clash, and if the number does not exist in that neighbourhood there is nowhere to leave the parcels.',
    },
    subnet: {
      term: 'Subnet /24',
      explanation: 'It is the group of addresses that share the first three numbers, such as 192.168.1.x, and that reach each other without going out to the Internet.',
      analogy:
        'It is the postcode of the neighbourhood the post office uses: homes sharing the same postcode (192.168.1.x) talk to each other without going out to another city.',
    },
    cable: {
      term: 'Cable versus WiFi',
      explanation: 'The cable is the physical connection through the Ethernet port; WiFi is the shared wireless connection.',
      analogy:
        'It is a conveyor belt of your own to the post office, instead of sharing the couriers with the whole neighbourhood: the belt is yours alone, the couriers are shared by everybody.',
    },
    wan: {
      term: 'WAN port',
      explanation: 'It is the router port that faces the Internet, kept apart from the local network ports.',
      analogy:
        'It is the loading dock of the post office: the lorries to the main office leave from there, and it is kept apart from the counters for the neighbourhood.',
    },
    lan: {
      term: 'LAN ports',
      explanation: 'They are the router ports for the local network: every cable takes one, and the router has four.',
      analogy:
        'They are the counters of the post office for the neighbourhood: every cable takes one, and when all four are taken nobody else gets in.',
    },
    nat: {
      term: 'NAT',
      explanation:
        'Home devices use private addresses and the router goes out to the Internet with a single public address. When the answer comes back, the router knows which device to hand it to.',
      analogy:
        'The post office forwards the parcels with its own return address and, with its records, knows which home to send the answer back to: on the way out every parcel carries the address of the office, not the address of each home.',
    },
  },
};
