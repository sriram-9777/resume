import { getChatGPTUser, type ChatGPTUser } from "../../chatgpt-auth";

export type ApiIdentity = { user: ChatGPTUser; response?: never } | { user?: never; response: Response };

export async function requireApiUser(): Promise<ApiIdentity> {
  const user = await getChatGPTUser();
  if (!user) {
    return { response: Response.json({ error: "Authentication required." }, { status: 401 }) };
  }
  return { user };
}
