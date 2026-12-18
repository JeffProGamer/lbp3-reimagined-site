// Where the site reads its live data: a Refresh server's API (/api/v3), tried in order.
// The private server on the PC that runs it answers at http://127.0.0.1:10061 (only on that PC).
// When the server is online for everyone, put its public address first, e.g. 'https://api.your-domain.example'.
// A visitor can also pick a server with ?server=<address> (remembered in their browser).
window.LBP3R_CONFIG = {
  servers: ['http://127.0.0.1:10061'],
  refreshSeconds: 60,  // at least 40: the server allows 12 statistics requests per 5 minutes
};
