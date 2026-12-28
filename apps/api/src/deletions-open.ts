/** Requests only an admin can finish: ones from Instagram or Facebook that broke, and people our email didn't reach. */
export const DELETIONS_OPEN = "not demo and status = 'asked' and (came_from <> 'form' or emailed is not true)";
