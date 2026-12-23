import { AiConversationScreen } from '@/features/ai/screens/AiConversationScreen';

/** The assistant opens straight into a new chat (2026-12-23); past chats are in the history. */
export default function AiChatRoute() {
  return <AiConversationScreen mode="new" />;
}
