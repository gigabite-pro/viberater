// Spotify artist genres -> interest slugs, before anything reaches the model.
// Rules are checked in order; the first substring match wins for each genre.
const GENRE_RULES: ReadonlyArray<[string, string]> = [
  ["reggaeton", "latin"], // before "reggae"
  ["amapiano", "afrobeats"],
  ["afro", "afrobeats"],
  ["naija", "afrobeats"],
  ["dancehall", "caribbean"],
  ["soca", "caribbean"],
  ["reggae", "caribbean"],
  ["latin", "latin"],
  ["bachata", "latin"],
  ["corrido", "latin"],
  ["k-pop", "kpop-jpop"],
  ["kpop", "kpop-jpop"],
  ["j-pop", "kpop-jpop"],
  ["anime", "kpop-jpop"],
  ["bollywood", "desi"],
  ["desi", "desi"],
  ["punjabi", "desi"],
  ["filmi", "desi"],
  ["lo-fi", "lofi-ambient"],
  ["lofi", "lofi-ambient"],
  ["ambient", "lofi-ambient"],
  ["chillhop", "lofi-ambient"],
  ["techno", "techno-rave"],
  ["rave", "techno-rave"],
  ["trance", "techno-rave"],
  ["drum and bass", "techno-rave"],
  ["dubstep", "techno-rave"],
  ["house", "house-dance"],
  ["edm", "house-dance"],
  ["disco", "house-dance"],
  ["dance", "house-dance"],
  ["electronic", "house-dance"],
  ["r&b", "rnb-soul"],
  ["rnb", "rnb-soul"],
  ["soul", "rnb-soul"],
  ["neo soul", "rnb-soul"],
  ["hip hop", "hiphop"],
  ["hip-hop", "hiphop"],
  ["rap", "hiphop"],
  ["drill", "hiphop"],
  ["trap", "hiphop"],
  ["grime", "hiphop"],
  ["metal", "rock-metal"],
  ["punk", "rock-metal"],
  ["hardcore", "rock-metal"],
  ["grunge", "rock-metal"],
  ["indie", "indie-alt"],
  ["alt z", "indie-alt"],
  ["alternative", "indie-alt"],
  ["shoegaze", "indie-alt"],
  ["bedroom", "indie-alt"],
  ["rock", "rock-metal"],
  ["jazz", "jazz-blues"],
  ["blues", "jazz-blues"],
  ["classical", "classical-score"],
  ["soundtrack", "classical-score"],
  ["orchestra", "classical-score"],
  ["score", "classical-score"],
  ["country", "country-folk"],
  ["folk", "country-folk"],
  ["americana", "country-folk"],
  ["bluegrass", "country-folk"],
  ["pop", "pop"],
];

export function genreToInterest(genre: string): string | null {
  const g = genre.toLowerCase();
  for (const [needle, slug] of GENRE_RULES) {
    if (g.includes(needle)) return slug;
  }
  return null;
}

/** Counts interest hits across genres and returns the ones that couldn't be mapped. */
export function mapGenres(genres: string[]): { counts: Record<string, number>; unmapped: string[] } {
  const counts: Record<string, number> = {};
  const unmapped: string[] = [];
  for (const genre of genres) {
    const slug = genreToInterest(genre);
    if (slug) counts[slug] = (counts[slug] ?? 0) + 1;
    else unmapped.push(genre);
  }
  return { counts, unmapped };
}
