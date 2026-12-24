// [name, start (Ma), International Chronostratigraphic Chart colour, what was alive]
const PERIODS = [
  ['Tonian', 1000, '#febf4e', 'Single-celled life and early algae.'],
  ['Cryogenian', 720, '#fecc5c', 'Life survives two near-global ice ages.'],
  ['Ediacaran', 635, '#fed96a', 'The first large, soft-bodied creatures.'],
  ['Cambrian', 538.8, '#7fa056', 'Most major animal groups appear, trilobites among them.'],
  ['Ordovician', 486.9, '#009270', 'Seas full of shellfish; the first land plants.'],
  ['Silurian', 443.1, '#b3e1b6', 'Jawed fish spread; small plants colonise the land.'],
  ['Devonian', 419.6, '#cb8c37', 'The age of fishes, and the first forests.'],
  ['Carboniferous', 358.9, '#67a599', 'Coal swamps, giant insects and the first reptiles.'],
  ['Permian', 298.9, '#f04028', 'Mammal ancestors such as Dimetrodon.'],
  ['Triassic', 251.9, '#812b92', 'The first dinosaurs and the first mammals.'],
  ['Jurassic', 201.4, '#34b2c9', 'Giant sauropods and the earliest birds.'],
  ['Cretaceous', 143.1, '#7fc64e', 'Flowering plants, and later Tyrannosaurus.'],
  ['Paleogene', 66, '#fd9a52', 'Mammals and birds take over from the dinosaurs.'],
  ['Neogene', 23, '#ffe619', 'Grasslands spread; the first human ancestors.'],
  ['Quaternary', 2.6, '#f9f97f', 'Ice ages, mammoths and modern humans.'],
  ['Future', -.5, '#dfe5ea', 'A forecast: one published idea of what comes next.'], // no chart colour exists yet
];
// t in Ma, below 0 for the future; look = present-day [lon, lat] whose plate the camera turns towards at that time
const EVENTS = [
  { t: -250, title: 'Pangaea Ultima', look: [5, 10], text: 'In this forecast the Atlantic has mostly closed and the continents ring a trapped inner sea. Other geologists expect the Pacific to close instead, or the Arctic.' },
  { t: -100, title: 'The Atlantic stops growing', look: [-25, 5], text: 'The Atlantic reaches its widest, then new subduction zones along its edges begin to swallow it. Nothing of the kind has clearly started today, so this is the forecast’s boldest guess.' },
  { t: -50, title: 'Africa splits', look: [28, 5], text: 'Eastern and southern Africa have pulled about 500 kilometres away, continuing the rift that is opening in East Africa today. The Mediterranean is nearly shut, and Los Angeles is sliding past San Francisco.' },
  { t: 0, title: 'Today', look: [-15, 15], text: 'Plates are still moving, at about the speed fingernails grow. The Atlantic widens by a couple of centimetres a year while the Pacific slowly shrinks.' },
  { t: 50, title: 'India meets Asia', look: [79, 24], text: 'After a fast run north, India begins to collide with Asia. The gap you see here was filled by India’s northern edge, since crumpled into the Himalaya, which are still rising.' },
  { t: 66, title: 'The dinosaurs’ last day', look: [-89, 21], text: 'An asteroid strikes what is now Mexico’s Yucatán coast. India is still an island, crossing the hotspot whose lavas built the Deccan Traps.' },
  { t: 90, title: 'A sea splits North America', look: [-98, 47], text: 'High seas flood the low middle of the continent, leaving land to the west and east. Sharks and giant marine reptiles swim over what is now Kansas.' },
  { t: 125, title: 'The South Atlantic opens', look: [-38, -8], text: 'South America and Africa unzip from the south. Follow Rio de Janeiro or Lagos to see how closely the two coasts once fitted.' },
  { t: 180, title: 'Pangaea starts to break', look: [-12, 22], text: 'North America pulls away from Africa and the Central Atlantic begins as a narrow seaway. Vast eruptions around 201 million years ago marked the rifting.' },
  { t: 252, title: 'The great dying', look: [-5, 30], text: 'Huge eruptions in Siberia coincide with the worst mass extinction known. Nearly all land is joined in one supercontinent, Pangaea.' },
  { t: 320, title: 'Pangaea comes together', look: [-10, 25], text: 'Gondwana drives into the northern continents. The collision raises a mountain chain through the Appalachians, Morocco and central Europe.' },
  { t: 430, title: 'Scotland joins England', look: [-3, 55], text: 'The Iapetus Ocean closes. Scotland, on the edge of Laurentia, meets England and Wales, on Avalonia, and the Caledonian mountains go up along the join.' },
  { t: 530, title: 'Gondwana assembled', look: [30, -5], text: 'Africa, South America, India, Antarctica and Australia are welded into one southern continent, as animal life diversifies rapidly in the seas.' },
  { t: 640, title: 'Snowball Earth', look: [20, -15], text: 'Glacial deposits formed close to the equator suggest that ice reached the tropics. This is the later of two such freezes. The ice itself is not drawn here.' },
  { t: 750, title: 'Rodinia breaks apart', look: [-95, 50], text: 'The supercontinent before Pangaea is splitting up. The rifts that open around ancient North America become new oceans.' },
  { t: 900, title: 'Rodinia', look: [-95, 50], text: 'Most of the world’s land is gathered around Laurentia, the old core of North America. The exact arrangement is still debated.' },
];
// Names ride on the plate beneath [lon, lat]; the older name applies before `was` Ma.
const NAMES = [
  { n: 'North America', at: [-98, 47], old: 'Laurentia', was: 320 },
  { n: 'South America', at: [-58, -10], old: 'Amazonia', was: 530 },
  { n: 'Africa', at: [22, 2], old: 'Congo', was: 530 },
  { n: 'Europe', at: [32, 57], old: 'Baltica', was: 430 },
  { n: 'Siberia', at: [105, 64] },
  { n: 'Arabia', at: [45, 24] },
  { n: 'India', at: [78, 20] },
  { n: 'China', at: [111, 38], old: 'North China', was: 230 },
  { n: 'Australia', at: [134, -24] },
  { n: 'Antarctica', at: [75, -76] },
  { n: 'Greenland', at: [-41, 72] },
];
const SUPER = [[-250, -215, 'Pangaea Ultima', [5, 10]], [175, 320, 'Pangaea', [-5, 12]], [330, 540, 'Gondwana', [22, 2]], [780, 930, 'Rodinia', [-98, 47]]];
const PLACES = [
  ['Beijing', 116.4, 39.9], ['Buenos Aires', -58.4, -34.6], ['Cairo', 31.2, 30], ['Cape Town', 18.6, -33.9], ['Delhi', 77.2, 28.6], ['Edinburgh', -3.2, 55.9],
  ['Lagos', 3.4, 6.5], ['London', -0.1, 51.5], ['Madrid', -3.7, 40.4], ['Moscow', 37.6, 55.8], ['Mumbai', 72.9, 19.1], ['Nairobi', 36.8, -1.3], ['New York', -74, 40.7],
  ['Paris', 2.3, 48.9], ['Perth', 115.9, -31.9], ['Rio de Janeiro', -43.2, -22.9], ['Riyadh', 46.7, 24.7], ['Sydney', 151.1, -33.8], ['Truro, Cornwall', -5.05, 50.26], ['Winnipeg', -97.1, 49.9],
].sort((a, b) => a[0].localeCompare(b[0]));
const CONT = ['North America', 'South America', 'Africa', 'India', 'Europe', 'Asia', 'Australia and the Pacific', 'Antarctica'];
const CONT_COL = ['#dd8a72', '#93bd5c', '#e8b84f', '#ee9db4', '#86a8dc', '#b796cc', '#62bfa3', '#e9efec'];
// Sites are recorded finds in the Paleobiology Database: [name, present-day lon, lat]. The distance shown is between the first two.
const FOSSILS = [
  { id: 'mesosaurus', n: 'Mesosaurus', t: 280, what: 'a small swimming reptile', text: 'It lived in shallow inland water and could hardly have crossed an ocean, yet it is found on both sides of the Atlantic.',
    sites: [['Brazil', -50.7, -25.5], ['Namibia', 18.2, -26.3], ['South Africa', 19.8, -31.5], ['Uruguay', -54, -31.9]] },
  { id: 'glossopteris', n: 'Glossopteris', t: 270, what: 'a seed-bearing tree', text: 'Its leaves turn up across the southern lands, even in Antarctica. The seeds were too heavy to blow across an ocean.',
    sites: [['India', 87, 23.7], ['Antarctica', 162.4, -84.2], ['Australia', 148.8, -23.3], ['South Africa', 27.9, -26.7], ['Brazil', -51, -25.5], ['Argentina', -68, -48], ['Madagascar', 44.8, -23.6], ['Falklands', -58.9, -51.8]] },
  { id: 'lystrosaurus', n: 'Lystrosaurus', t: 250, what: 'a stocky plant-eater', text: 'It survived the great dying and became one of the commonest land animals. It walked overland between places that are now oceans apart.',
    sites: [['South Africa', 26, -30.5], ['India', 86.9, 23.6], ['Antarctica', -174.8, -85.1], ['China', 88.8, 44], ['Russia', 45.3, 56.9]] },
  { id: 'cynognathus', n: 'Cynognathus', t: 245, what: 'a dog-sized hunter related to mammals', text: 'A land animal through and through, found in South America, Africa and Antarctica.',
    sites: [['Argentina', -68.6, -34.9], ['South Africa', 27.2, -31.7], ['Antarctica', 164.1, -84.3], ['Namibia', 16.5, -21.1], ['Zambia', 33, -10.9], ['Tanzania', 35.2, -10.3]] },
];
const SITE = 'https://plate-tectonics.pages.dev/';
