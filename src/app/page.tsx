import ShantiTrackApp from "@/components/ShantiTrackApp";
import { getSessionUser } from "@/lib/auth";
import { fetchUserState } from "@/lib/db";
import { DEFAULT_STATE } from "@/lib/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export default async function HomePage() {
  const user = await getSessionUser();
  let initialState = DEFAULT_STATE;
  let dbConnected = false;

  if (user) {
    try {
      initialState = await fetchUserState(user.id);
      dbConnected = true;
    } catch (err) {
      console.error("Initial Turso fetch failed:", err);
    }
  }

  return (
    <ShantiTrackApp
      initialUser={user}
      initialState={initialState}
      initialDbConnected={dbConnected}
    />
  );
}
