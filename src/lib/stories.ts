export type StoryGrammarNote = {
  pattern: string
  meaning_id: string
  hsk_level: number
  explanation_id?: string
  example?: string
  story_example?: {
    zh: string
    id: string
    highlight?: string
  }
}

export type StoryMetadata = {
  id: string
  slug: string
  title_id: string
  title_zh: string
  title_pinyin?: string | null
  author: string | null
  category: string
  hsk_level: number
  cover_url: string | null
  accent_color: string | null
  is_premium: boolean
  favorite_count: number
  synopsis_lead: string | null
  synopsis_body: string | null
  tags: string[]
  grammar_notes: StoryGrammarNote[]
  attribution: string | null
  is_published: boolean
  sort_order: number
}
