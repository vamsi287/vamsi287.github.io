# BGP Packet Walk

Interactive educational five-AS BGP simulation. Open `index.html` in a modern browser or serve this directory as a static site. No backend or account is required.

- Six scenarios: FSM, UPDATE, packet flow, link failure, withdrawal, retry and timers.
- 9 routers, 11 links, 82 scripted events (59 transmissions, 23 local events).
- Interface addressing, Loopback0 IDs, zoomable topology, packet inspector, routing table and illustrative IOS configurations.

Checks: `node test-addresses.cjs`. To regenerate the topology PNG, install Node.js and `sharp`, then run `node diagrams.cjs`.

This is a scripted educational model and does not claim actual router output or measured convergence.
