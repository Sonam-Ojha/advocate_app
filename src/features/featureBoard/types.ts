/** Phase 18 (D7): the feature board as advocates and clients see it (mirrors the website copy — keep in sync). */
export type BoardStatus = 'open' | 'planned' | 'in_progress' | 'released';

export interface BoardItem {
  uuid: string;
  title: string;
  description: string | null;
  status: BoardStatus;
  coming_soon: boolean;
  /** `YYYY-MM` */
  expected: string | null;
  votes: number;
  voted: boolean;
  votable: boolean;
  released_at: string | null;
}

export interface BoardPage {
  items: BoardItem[];
  pagination: { page: number; per_page: number; total: number; last_page: number }
  coming_soon: BoardItem[];
  feature_labels: Record<string, string>;
}
