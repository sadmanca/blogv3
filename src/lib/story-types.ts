export type StorySlideFit = 'cover' | 'contain'

export interface StorySlideDefinition {
  id?: string
  image?: string
  video?: string
  poster?: string
  alt: string
  caption: string
  fit?: StorySlideFit
  durationMs?: number
}

export interface StoryDefinition {
  id: string
  title: string
  shortTitle: string
  tag: string
  settings: string
  postId: string
  description: string
  slides: StorySlideDefinition[]
}

export interface StorySlide {
  id: string
  type: 'image' | 'video'
  src: string
  poster?: string
  alt: string
  caption: string
  fit: StorySlideFit
  durationMs?: number
}

export interface StoryIconData {
  name: string
  body: string
  width: number
  height: number
  left: number
  top: number
}

export interface StoryColors {
  bgLight: string
  iconLight: string
  bgDark: string
  iconDark: string
}

export interface PublicStory {
  id: string
  title: string
  shortTitle: string
  tag: string
  settings: string
  description: string
  postId: string
  postUrl: string
  postTitle: string
  dateLabel: string
  readTime: string
  icon: StoryIconData
  colors: StoryColors
  slides: StorySlide[]
}
