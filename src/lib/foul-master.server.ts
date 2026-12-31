/**
 * The Foul Mouth master script, for the website's server. The words live in supabase/functions/_shared/foul-master.ts
 * so the song writer reads the very same file. Server only: the browser never gets the lists.
 */
export * from "../../supabase/functions/_shared/foul-master";
