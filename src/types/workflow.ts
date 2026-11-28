export type NicheId =
  | 'tech-ai'
  | 'viral-internet'
  | 'ai-tools'
  | 'science-future'
  | 'bengali-moral'
  | 'food-making'
  | 'madhyamik-imp';

export interface TrendSource {
  title: string;
  uri: string;
}

export interface TrendTopic {
  id: string;
  niche: NicheId;
  headline: string;
  angle: string;
  summary: string;
  keyStat: string;
  hookIdea: string;
  sources: TrendSource[];
  discoveredAt: string;
}

export type VisualMotif =
  | 'kinetic-burst'
  | 'neural-nodes'
  | 'trend-chart'
  | 'terminal-card'
  | 'versus-split'
  | 'orbital-badges'
  | 'alert-pulse'
  | 'cartoon-story'
  | 'culinary-prep'
  | 'culinary-simmer'
  | 'culinary-plate'
  | 'exam-board'
  | 'question-reveal';

export interface SceneColorTheme {
  bg: string;
  accent: string;
  ink: string;
  secondary: string;
}

export interface StoryCharacter {
  id: string;
  name: string;
  role: string;
  gender: 'male' | 'female';
  ageGroup: 'young' | 'adult' | 'elder';
  skinTone: string;
  hairColor: string;
  hairStyle: 'short-parted' | 'bun' | 'slick-grey' | 'braid' | 'curly';
  outfitStyle: 'kurta' | 'sari' | 'shirt-pants' | 'jacket' | 'student-uniform';
  outfitColor: string;
  accentColor: string;
  facialHair?: 'none' | 'beard' | 'mustache';
  glasses?: boolean;
}

export interface SceneDialogue {
  speakerId: string;
  speakerName: string;
  line: string;
  highlightWord?: string;
}

export type CartoonEnvironment =
  | 'club-porch'
  | 'tea-stall'
  | 'office-room'
  | 'village-veranda'
  | 'night-pond'
  | 'night-street'
  | 'alleyway'
  | 'classroom-board'
  | 'night-study'
  | 'exam-analytics'
  | 'question-stage'
  | 'moral-card';

export type CartoonCamera =
  | 'wide'
  | 'medium'
  | 'closeup-left'
  | 'closeup-right'
  | 'zoom-in'
  | 'pan-slow';

export type CartoonAction =
  | 'confront'
  | 'talk'
  | 'walk'
  | 'phone-call'
  | 'flashlight'
  | 'handover'
  | 'collapse'
  | 'apologize'
  | 'handshake'
  | 'study'
  | 'reflect';

export type CartoonEmotion =
  | 'angry'
  | 'sad'
  | 'shocked'
  | 'guilty'
  | 'calm'
  | 'happy'
  | 'suspicious';

export type CartoonProp =
  | 'phone'
  | 'tea-cup'
  | 'torch'
  | 'notebook'
  | 'milk-can'
  | 'bag'
  | 'mic'
  | 'book'
  | 'none';

export interface CartoonSceneDirection {
  environment: CartoonEnvironment;
  camera: CartoonCamera;
  timeBadge?: string;
  action: CartoonAction;
  emotion: CartoonEmotion;
  prop: CartoonProp;
  characterIds: string[];
  dialogue?: SceneDialogue;
  highlightSubtitleWord?: string;
  bookTitle?: string;
  lawTitle?: string;
  questionNumber?: string;
  questionText?: string;
  markWeight?: string;
  probabilityPct?: number;
}

export interface RecipeStepDirection {
  stepNumber: number;
  ingredients: string[];
  tempOrTime?: string;
}

export interface VideoScene {
  id: string;
  label: string;
  narration: string;
  headlineWords: string[];
  highlightWord: string;
  captionBadge: string;
  statCallout: string;
  visualMotif: VisualMotif;
  theme: SceneColorTheme;
  durationSec: number;
  cartoon?: CartoonSceneDirection;
  recipeStep?: RecipeStepDirection;
}

export interface VideoScript {
  title: string;
  hook: string;
  fullNarration: string;
  youtubeTitle: string;
  youtubeDescription: string;
  youtubeTags: string[];
  instagramCaption: string;
  instagramHashtags: string[];
  estimatedDurationSec: number;
  scenes: VideoScene[];
  storyMode?: 'kinetic' | 'bengali-cartoon' | 'food-making' | 'madhyamik-imp';
  characters?: StoryCharacter[];
  brandHandle?: string;
  sceneDurationsSec?: number[];
}

export type PublishState = 'idle' | 'uploading' | 'published' | 'skipped' | 'error';

export interface PlatformPublishResult {
  status: PublishState;
  url?: string;
  postId?: string;
  message?: string;
  publishedAt?: string;
}

export type WorkflowStatus =
  | 'idle'
  | 'discovering'
  | 'scripting'
  | 'rendering'
  | 'awaiting_approval'
  | 'publishing'
  | 'completed'
  | 'error';

export interface WorkflowRun {
  id: string;
  createdAt: string;
  niche: NicheId;
  status: WorkflowStatus;
  currentStepIndex: number;
  statusMessage: string;
  error?: string;
  trend?: TrendTopic;
  script?: VideoScript;
  audioBase64?: string;
  audioMimeType?: string;
  videoId?: string;
  videoUrl?: string;
  videoFormat?: 'mp4' | 'webm';
  videoDurationSec?: number;
  youtube: PlatformPublishResult;
  instagram: PlatformPublishResult;
}

export interface OAuthConnectionStatus {
  configured: boolean;
  connected: boolean;
  accountName?: string;
  accountHandle?: string;
  accountId?: string;
  callbackUrl: string;
  missingEnvVars: string[];
  note?: string;
}

export interface ConnectionsState {
  appUrl: string;
  youtube: OAuthConnectionStatus;
  instagram: OAuthConnectionStatus;
}
