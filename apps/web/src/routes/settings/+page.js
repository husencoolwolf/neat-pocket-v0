/**
 * SvelteKit Page Load function for Settings route.
 * Resolves the parent layout load data (retrieving the user details).
 * @param {object} context - SvelteKit load context.
 * @returns {Promise<object>} Resolved parent data containing user.
 */
export async function load({ parent }) {
  const { user } = await parent();
  return { user };
}
