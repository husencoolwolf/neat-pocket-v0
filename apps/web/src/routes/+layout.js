export function load({ data }) {
  return {
    user: data?.user || null
  };
}
