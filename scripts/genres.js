/* Encore – geprüfte Genres. Deezer liefert nur das Genre des Albums (oft falsch: „Alternative“ → Billie Eilish als Rock).
   Darum hier von Hand je Interpret, mit Ausnahmen je Song. Fünf Genres, so wie Spieler sie einordnen würden:
     pop · rock · hiphop · dance (Disco, Eurodance, Electro/House) · rnb (Soul, Funk, Motown, R&B)
   Gegengeprüft mit MusicBrainz (scripts/check-genres-mb.js): Abweichungen je Song von Hand entschieden.
   Neue Karten ohne Eintrag hier: build-cards.js meldet sie – dann ergänzen. */
const ARTIST = {
  '10cc': 'pop', '2 Unlimited': 'dance', '24kGoldn': 'pop', '4 Non Blondes': 'rock', '50 Cent': 'hiphop', 'a-ha': 'pop', 'ABBA': 'pop',
  'AC/DC': 'rock', 'Ace of Base': 'pop', 'Adele': 'pop', 'Aerosmith': 'rock', 'Alan Walker': 'dance', 'Alanis Morissette': 'rock',
  'Alex Warren': 'pop', 'Alice Cooper': 'rock', 'Alicia Keys': 'rnb', 'Alphaville': 'pop', 'Amy Winehouse': 'rnb', 'Anita Ward': 'dance',
  'Annie Lennox': 'pop', 'Aqua': 'dance', 'Arctic Monkeys': 'rock', 'Aretha Franklin': 'rnb', 'Ariana Grande': 'pop', 'Arizona Zervas': 'hiphop',
  'Artemas': 'pop', 'Ava Max': 'pop', 'Avicii': 'dance', 'Avril Lavigne': 'rock', 'Baccara': 'dance', 'Backstreet Boys': 'pop',
  'Bananarama': 'pop', 'Band Aid': 'pop', 'Barry White': 'rnb', 'Bastille': 'pop', 'Bee Gees': 'pop', 'Belinda Carlisle': 'pop',
  'benny blanco': 'pop', 'Benson Boone': 'pop', 'Berlin': 'pop', 'Beyoncé': 'rnb', 'Bill Withers': 'rnb', 'Billie Eilish': 'pop',
  'Billy Joel': 'pop', 'Black Box': 'dance', 'Black Sabbath': 'rock', 'Blink-182': 'rock', 'Blondie': 'rock', 'Bloodhound Gang': 'rock',
  'Blue Öyster Cult': 'rock', 'Blur': 'rock', 'Bob Dylan': 'rock', 'Bon Jovi': 'rock', 'Boney M.': 'dance', 'Bonnie Tyler': 'rock',
  "Booker T. & the M.G.'s": 'rnb', 'Boston': 'rock', 'Boyz II Men': 'rnb', 'Brandy': 'rnb', 'Britney Spears': 'pop', 'Bronski Beat': 'pop',
  'Bruce Springsteen': 'rock', 'Bruno Mars': 'pop', 'Bryan Adams': 'rock', 'Calvin Harris': 'dance', 'Camila Cabello': 'pop', 'Cardi B': 'hiphop',
  'Celine Dion': 'pop', 'Chappell Roan': 'pop', 'Charles & Eddie': 'rnb', 'Charli XCX': 'pop', 'Charlie Puth': 'pop', 'Cher': 'pop',
  'Chic': 'dance', 'Childish Gambino': 'hiphop', 'Chris Brown': 'rnb', 'Chris de Burgh': 'pop', 'Christina Aguilera': 'pop', 'Ciara': 'rnb',
  'Clean Bandit': 'dance', 'Coldplay': 'rock', 'Coolio': 'hiphop', 'Creedence Clearwater Revival': 'rock', 'Culture Beat': 'dance',
  'Culture Club': 'pop', 'Cutting Crew': 'rock', 'Cyndi Lauper': 'pop', 'DaBaby': 'hiphop', 'Daft Punk': 'dance', 'Daniel Powter': 'pop',
  'David Bowie': 'rock', 'David Guetta': 'dance', 'David Kushner': 'pop', 'Dean Martin': 'pop', 'Deee-Lite': 'dance', 'Deep Purple': 'rock',
  'Def Leppard': 'rock', 'Depeche Mode': 'pop', "Destiny's Child": 'rnb', 'Dexys Midnight Runners': 'pop', 'Diana Ross': 'rnb', 'Dido': 'pop',
  'Dire Straits': 'rock', 'Doja Cat': 'pop', 'Dr. Alban': 'dance', 'Dr. Dre': 'hiphop', 'Drake': 'hiphop', 'Dua Lipa': 'pop', 'Duck Sauce': 'dance',
  'Duffy': 'rnb', 'Eagles': 'rock', 'Earth, Wind & Fire': 'rnb', 'Ed Sheeran': 'pop', 'Ella Henderson': 'pop', 'Ellie Goulding': 'pop',
  'Elton John': 'pop', 'Elton John & Dua Lipa': 'pop', 'Elvis Presley': 'pop', 'Eminem': 'hiphop', 'Estelle': 'rnb', 'Europe': 'rock',
  'Eurythmics': 'pop', 'Evanescence': 'rock', 'Farruko': 'dance', 'Fergie': 'pop', 'Fleetwood Mac': 'rock', 'Flo Rida': 'hiphop',
  'Foo Fighters': 'rock', 'Frank Sinatra': 'pop', 'Franz Ferdinand': 'rock', 'Free': 'rock', 'Fugees': 'hiphop', 'George Michael': 'pop',
  'Gerry Rafferty': 'rock', "Gilbert O'Sullivan": 'pop', 'Gnarls Barkley': 'pop', 'Goo Goo Dolls': 'rock', 'Gorillaz': 'hiphop', 'Gotye': 'pop',
  'Gracie Abrams': 'pop', 'Green Day': 'rock', "Guns N' Roses": 'rock', 'Halsey': 'pop', 'Hanson': 'pop', 'Harry Styles': 'pop', 'Hozier': 'rock',
  'Huey Lewis & The News': 'rock', 'Iggy Azalea': 'hiphop', 'Imagine Dragons': 'rock', 'INXS': 'rock', 'Irene Cara': 'pop', 'Jack Harlow': 'hiphop',
  'James Blunt': 'pop', 'James Brown': 'rnb', 'James Morrison': 'pop', 'Jamiroquai': 'rnb', 'Janis Joplin': 'rock', 'Jason Derulo': 'pop',
  'Jason Mraz': 'pop', 'Jawsh 685 & Jason Derulo': 'pop', 'Jay-Z': 'hiphop', 'Jefferson Airplane': 'rock', 'Jennifer Lopez': 'pop', 'Jessie J': 'pop',
  'Joel Corry': 'dance', 'John Lennon': 'pop', 'John Newman': 'pop', 'John Travolta': 'pop', 'Jon Bon Jovi': 'rock', 'Journey': 'rock',
  'Joy Division': 'rock', 'Justin Bieber': 'pop', 'Justin Timberlake': 'pop', 'Kaiser Chiefs': 'rock', 'Kajagoogoo': 'pop', 'Kansas': 'rock',
  'Kanye West': 'hiphop', 'Kaoma': 'pop', 'Kate Bush': 'pop', 'Katy Perry': 'pop', 'KC and the Sunshine Band': 'dance', 'Keane': 'rock',
  'Kelis': 'rnb', 'Kendrick Lamar': 'hiphop', 'Kesha': 'pop', 'Kim Carnes': 'pop', 'Kim Wilde': 'pop', 'Kings of Leon': 'rock',
  'Kool & the Gang': 'rnb', 'Kris Kross': 'hiphop', 'Kungs': 'dance', 'Kygo': 'dance', 'Kylie Minogue': 'pop', 'Lady Gaga': 'pop',
  'Lana Del Rey': 'pop', 'Las Ketchup': 'pop', 'Laura Branigan': 'pop', 'Led Zeppelin': 'rock', 'Lenny Kravitz': 'rock', 'Leona Lewis': 'pop',
  'Lil Nas X': 'hiphop', 'Lil Wayne': 'hiphop', 'Lily Allen': 'pop', 'Limahl': 'pop', 'Linkin Park': 'rock', 'Lionel Richie': 'rnb', 'Lizzo': 'pop',
  'LMFAO': 'dance', 'Lorde': 'pop', 'Loreen': 'pop', 'Lou Bega': 'pop', 'Lou Reed': 'rock', 'Louis Armstrong': 'pop', 'Luis Fonsi': 'pop',
  'Lynyrd Skynyrd': 'rock', 'Macklemore & Ryan Lewis': 'hiphop', 'Madonna': 'pop', 'Major Lazer': 'dance', 'Måneskin': 'rock',
  'Mariah Carey': 'pop', 'Mark Ambor': 'pop', 'Mark Morrison': 'rnb', 'Mark Ronson': 'pop', 'Maroon 5': 'pop', 'Marshmello': 'dance',
  'Martin Garrix': 'dance', 'Marvin Gaye': 'rnb', 'Massive Attack': 'dance', 'MC Hammer': 'hiphop', 'Meghan Trainor': 'pop',
  'Meredith Brooks': 'rock', 'Metallica': 'rock', 'Michael Jackson': 'pop', 'Michael Sembello': 'pop', 'Michel Teló': 'pop', 'Mika': 'pop',
  'Miley Cyrus': 'pop', 'Missy Elliott': 'hiphop', 'Moby': 'dance', 'Modjo': 'dance', 'Mumford & Sons': 'rock', 'Mungo Jerry': 'pop',
  'Murray Head': 'pop', 'Muse': 'rock', 'Musical Youth': 'pop', 'My Chemical Romance': 'rock', 'Nancy Sinatra': 'pop', 'Natalie Imbruglia': 'pop',
  'Nelly': 'hiphop', 'Nelly Furtado': 'pop', 'New Order': 'dance', 'Nickelback': 'rock', 'Nicki Minaj': 'hiphop', 'Nirvana': 'rock',
  'Oasis': 'rock', 'Olivia Dean': 'rnb', 'Olivia Newton-John': 'pop', 'Olivia Rodrigo': 'pop', 'OneRepublic': 'pop', 'Otis Redding': 'rnb',
  'OutKast': 'hiphop', 'Owl City': 'pop', 'P!nk': 'pop', 'Panic! At The Disco': 'rock', 'Paul Anka': 'pop', 'Pet Shop Boys': 'pop',
  'Peter Gabriel': 'rock', 'Pharrell Williams': 'pop', 'Phil Collins': 'pop', 'Pink Floyd': 'rock', 'PinkPantheress': 'pop', 'Pitbull': 'dance',
  'Portugal. The Man': 'rock', 'Post Malone': 'pop', 'Powfu': 'hiphop', 'Prince': 'pop', 'Procol Harum': 'rock', 'PSY': 'pop', 'Queen': 'rock',
  'R.E.M.': 'rock', 'Radiohead': 'rock', 'Rage Against the Machine': 'rock', 'Ray Charles': 'rnb', 'Ray Parker Jr.': 'pop',
  'Red Hot Chili Peppers': 'rock', 'Rednex': 'dance', 'Richard Marx': 'pop', 'Rick Astley': 'pop', 'Rick James': 'rnb', 'Ricky Martin': 'pop',
  'Rihanna': 'pop', 'Robin Thicke': 'rnb', 'ROSÉ': 'pop', 'Roy Orbison': 'rock', 'Run-DMC': 'hiphop', 'Sabrina Carpenter': 'pop', 'Sade': 'rnb',
  'Sam Smith': 'pop', 'Santana': 'rock', 'Savage Garden': 'pop', 'Scorpions': 'rock', 'Scott McKenzie': 'pop', 'Sean Kingston': 'pop',
  'Sean Paul': 'pop', 'Selena Gomez': 'pop', 'Shaboozey': 'pop', 'Shaggy': 'pop', 'Shakira': 'pop', 'Shawn Mendes': 'pop', 'Sia': 'pop',
  'Simon & Garfunkel': 'pop', 'Simple Minds': 'rock', "Sinéad O'Connor": 'pop', 'Sister Sledge': 'dance', 'Smash Mouth': 'rock', 'Snap!': 'dance',
  'Snoop Dogg': 'hiphop', 'Snoop Doggy Dogg': 'hiphop', 'Snow Patrol': 'rock', 'Soft Cell': 'pop', 'Soulja Boy': 'hiphop', 'Spandau Ballet': 'pop',
  'Spice Girls': 'pop', 'Steppenwolf': 'rock', 'Steve Lacy': 'rnb', 'Stevie Wonder': 'rnb', 'Stromae': 'pop', 'Sugar Ray': 'pop', 'Survivor': 'rock',
  'Suzanne Vega': 'pop', 'Swedish House Mafia': 'dance', 'T. Rex': 'rock', 'T.I.': 'hiphop', 'Taio Cruz': 'pop', 'Tame Impala': 'rock',
  'Tate McRae': 'pop', 'Taylor Swift': 'pop', 'Tears for Fears': 'pop', 'Technotronic': 'dance', 'Teddy Swims': 'rnb', "The B-52's": 'pop',
  'The Bangles': 'pop', 'The Beach Boys': 'pop', 'The Beatles': 'rock', 'The Black Eyed Peas': 'hiphop', 'The Buggles': 'pop',
  'The Chainsmokers': 'dance', 'The Clash': 'rock', 'The Cranberries': 'rock', 'The Doors': 'rock', 'The Jackson 5': 'rnb',
  'The Jimi Hendrix Experience': 'rock', 'The Kid LAROI': 'pop', 'The Killers': 'rock', 'The Kinks': 'rock', 'The Knack': 'rock',
  'The Notorious B.I.G.': 'hiphop', 'The Offspring': 'rock', 'The Police': 'rock', 'The Prodigy': 'dance', 'The Pussycat Dolls': 'pop',
  'The Righteous Brothers': 'pop', 'The Rolling Stones': 'rock', 'The Ronettes': 'pop', 'The Smashing Pumpkins': 'rock', 'The Supremes': 'rnb',
  'The Weeknd': 'pop', 'The White Stripes': 'rock', 'The Who': 'rock', 'Thin Lizzy': 'rock', 'Tiësto': 'dance', 'Timbaland': 'pop',
  'Tina Turner': 'pop', 'TLC': 'rnb', 'Tommy Richman': 'rnb', 'Tones and I': 'pop', 'Toni Braxton': 'rnb', 'Toto': 'rock', 'Tracy Chapman': 'pop',
  'Train': 'pop', 'Travis Scott': 'hiphop', 'Twenty One Pilots': 'rock', 'U2': 'rock', 'USA for Africa': 'pop', 'Usher': 'rnb', 'Van Morrison': 'rock',
  'Vanessa Carlton': 'pop', 'Vanilla Ice': 'hiphop', 'Vengaboys': 'dance', 'Village People': 'dance', 'Weezer': 'rock', 'Wet Wet Wet': 'pop',
  'Wham!': 'pop', 'Wheatus': 'rock', 'Whitney Houston': 'pop', 'Wild Cherry': 'rnb', 'Wiz Khalifa': 'hiphop', 'Zedd': 'dance',
};
// Ausnahmen: „Interpret|Titel“ (Titel klein, Anfang genügt)
const SONG = {
  'Beyoncé|break my soul': 'dance', 'Coldplay|my universe': 'pop', 'Doja Cat|paint the town red': 'hiphop', 'Lil Nas X|montero': 'pop',
  'Mariah Carey|we belong together': 'rnb', 'Post Malone|rockstar': 'hiphop', 'The Black Eyed Peas|i gotta feeling': 'pop',
  'The Black Eyed Peas|boom boom pow': 'pop', 'The Weeknd|starboy': 'rnb', 'The Weeknd|the hills': 'rnb', 'Whitney Houston|i wanna dance': 'pop',
  'Billy Joel|we didn': 'rock', 'Simon & Garfunkel|mrs. robinson': 'rock', 'Fugees|killing me softly': 'rnb', 'Bon Jovi|always': 'rock', 'Mark Ronson|valerie': 'rnb',
};
function genreOf(s, fallback) {
  const t = String(s.t).toLowerCase();
  for (const [k, g] of Object.entries(SONG)) { const [a, ti] = k.split('|'); if (a === s.a && t.startsWith(ti)) return { g, ok: true }; }
  if (ARTIST[s.a]) return { g: ARTIST[s.a], ok: true };
  return { g: fallback, ok: false };
}
module.exports = { ARTIST, SONG, genreOf };
