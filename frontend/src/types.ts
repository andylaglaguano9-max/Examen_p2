export interface Page<T> { items: T[]; number: number; size: number; total: number }
export interface Movie {
  id: number; title: string; originalTitle: string | null; runtime: number | null;
  releaseDate: string | null; availableGlobally: boolean | null; locale: string | null;
}
export interface Show {
  id: number; title: string; originalTitle: string | null; releaseDate: string | null;
  availableGlobally: boolean | null; locale: string | null; seasonCount: number;
}
export interface Season {
  id: number; title: string; originalTitle: string | null; seasonNumber: number | null;
  runtime: number | null; releaseDate: string | null; tvShowId: number | null; showTitle: string | null;
}
export interface PeriodViews {
  duration: 'WEEKLY' | 'SEMI_ANNUALLY'; startDate: string; endDate: string; hoursViewed: number;
  views: number | null; viewRank: number | null; weeksInTop10: number | null;
}
export interface Ranked {
  kind: 'movie' | 'show'; id: number; title: string; subtitle: string | null;
  hours: number; views: number; weeks: number | null;
}
export interface Home {
  weekStart: string | null; weekEnd: string | null; topMovies: Ranked[]; topShows: Ranked[];
  recentMovies: Movie[]; recentShows: Show[];
}
export interface Stats {
  movies: number; shows: number; seasons: number; mostViewedMovies: Ranked[]; mostViewedShows: Ranked[];
  weeklyHours: { weekStart: string; movieHours: number; showHours: number }[];
}
export interface Audit {
  occurredAt: string; entity: string; entityId: number; action: string; title: string; actor: string; requestId: string;
}
export interface Session { role: 'ADMINISTRADOR' | 'LECTOR' | 'SIN_ROL'; permissions: string[]; provider: string }
