// Operations files are keyed by stable sector IDs. The guide numbers identify
// the nine locations, independent of the order in which they are played.
window.DISPATCH = {
  tangle:{
    number:'06',owner:'Glitchborn',face:'glitch',
    intro:'The city map says these tunnels collapsed. Hold the old subway junction until the last unregistered families reach shelter.',
    ending:'The train slips past the barricade. Hundreds of families disappear into a station the Overlords still believe is buried.',
    calls:[
      ['The sentries scan for implants at every turnstile. We need a courier who was born without one.','glitch'],
      ['A derailed carriage blocks the exit. Send the fighters with heavy analog augments to lift it.','chain'],
      ['An inspector will look away for the right price. Can anyone move forbidden tokens without a trace?','coin'],
      ['Overwrite the route on their mainframe. We need the station to read “collapsed” again.','node']
    ]
  },
  bazaar:{
    number:'04',owner:'Coinbrokers',face:'coin',
    intro:'The last trades the Spire cannot see happen on this abandoned exchange floor. Keep the off-chain market open.',
    ending:'The screens come back to life. Before the next bell, the Coinbrokers have paid for a month of supplies for the entire Underground.',
    calls:[
      ['Those exchange screens are broadcasting names. Patch a false identity into each feed.','node'],
      ['The armory needs a new settlement channel, completely outside the Master Ledger.','coin'],
      ['We need someone to tail a suspicious buyer. Their glasses detect every registered implant.','glitch'],
      ['The auction vault is jammed. Send someone strong enough to tear the hinges off it.','chain']
    ]
  },
  relay:{
    number:'07',owner:'Nodewalkers',face:'node',
    intro:'Buried radio dishes still point at the Overcity. Guard the array as it breaks through the data smog to broadcast a message of freedom.',
    ending:'Every screen in the Overcity flickers. For eleven seconds, the people hear a voice the Singularity never approved.',
    calls:[
      ['The antenna mount is bent. Bring the crew with weaponized limbs to force it back into position.','chain'],
      ['We caught a Singularity command. Who can splice a truth-virus into its data stream?','node'],
      ['The replacement amplifier is contraband. Find the people who can finance the purchase.','coin'],
      ['A dead zone runs beneath their patrol. We need an unregistered scout to map it.','glitch']
    ]
  },
  foundry:{
    number:'05',owner:'Chainbreakers',face:'chain',
    intro:'Defend the geothermal armory where the rebels trade their neural implants for analog augments.',
    ending:'The furnace burns through the night. By dawn every shelter in the Underground will have weapons, and every Chainbreaker will have a choice.'
  },
  morgue:{
    number:'08',owner:'Underground archive',face:'node',
    intro:'These frozen servers predate the Master Ledger. Protect the last unaltered records of the world before the Betrayal.',
    ending:'A child opens the first restored file. It shows a street festival where nobody wore an implant and nobody had to hide.',
    calls:[
      ['Our coolant budget is frozen. Who can move payment through the hidden exchange?','coin'],
      ['Move the witnesses to the archive through forgotten subway tunnels. Send guides born off the ledger.','glitch'],
      ['A modern terminal is trying to register the archive. Who can hijack it from inside the network?','node'],
      ['The frost sealed the archive door. We need the team with heavy mechanical arms.','chain']
    ]
  },
  piers:{
    number:'09',owner:'Contested · Smugglers',face:'coin',
    intro:'At the edge of the toxic canals, a shipment of off-world tech is changing hands. Protect the dock through high tide.',
    ending:'The last crane swings clear. A rusting freighter drifts away with an empty hold and the rebels have the parts they need.',
    calls:[
      ['The importer demands a bribe in a banned token. Who can settle the deal?','coin'],
      ['The automated crane has a new owner. Find a data-mystic to take control of its console.','node'],
      ['A cargo sling snapped. We need fighters with enough augmented strength to hold this crate.','chain'],
      ['Find a saboteur who can slip past implant scanners into the water processing plant.','glitch']
    ]
  },
  bliss:{
    number:'03',owner:'Neuralifes',face:'neural',
    intro:'BlissHaven logs every emotion. Keep the surveillance feed offline while the residents escape through the synthetic gardens.',
    ending:'For the first time, a woman in the garden cries in public. No drone comes. The cameras are dark.',
    calls:[
      ['Every anxious thought summons a patrol. Who can replace the emotional telemetry with a loop?','node'],
      ['A pocket of homes has gone dark. Send scouts the neural sensors cannot detect.','glitch'],
      ['The gates have no manual release. We need the warriors with reinforced limbs.','chain'],
      ['The evacuees need funds that cannot be frozen. Find an off-chain financier.','coin']
    ]
  },
  corrective:{
    number:'02',owner:'The Singularity',face:'ai',
    intro:'The Corrective rewrites the minds of dissenters. Protect the bypass while the Underground evacuates its patients.',
    ending:'The last surgical arm goes still. A patient sits up and remembers her own name.',
    calls:[
      ['The power surge will destroy any active implant. Send fighters who survived having theirs removed.','chain'],
      ['A guard is selling the floor plan. Find a broker who can pay in forbidden tokens.','coin'],
      ['We need a courier who has never appeared on the birth registry to collect a patient.','glitch'],
      ['A recalibration order is queued. Forge the doctor’s credentials to cancel it.','node']
    ]
  },
  spire:{
    number:'01',owner:'Overlords · The Singularity',face:'lord',
    intro:'At the summit of the Overcity, the Master Ledger records every movement and emotion. Hold the link as the rebels sever its control.',
    ending:'The Singularity goes silent. Across Alpha City, a million neural feeds cut to static. For the first time in decades, the people hear their own thoughts.',
    calls:[
      ['The last elevator audits every implant. Our infiltrator must be born outside the system.','glitch'],
      ['Break the onyx gate. We need soldiers carrying the Foundry’s heaviest augments.','chain'],
      ['The dynasties are draining the city accounts. Move the reserves off-chain before they finish.','coin'],
      ['The core is exposed. Send the data-mystics with modified implants to hijack the Master Ledger.','node']
    ]
  },
  city:{
    number:'07',owner:'Underground',face:'glitch',
    intro:'The original rooftop defense. Keep the rebel transmitter alive above the warehouses of Alpha City.',
    ending:'The signal is out. The Underground has a way to reach the people above.'
  }
};
