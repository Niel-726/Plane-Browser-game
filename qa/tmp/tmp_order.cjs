// Verify React effect ordering: child effect (City) vs parent effect (Scene).
// City is a child of Scene, so City.useEffect runs FIRST, then Scene.useEffect.
// Scene clears gameRef.buildings AFTER City populated it -> buildings wiped.
console.log("Scene.jsx effect (line 48-57) runs AFTER City.jsx effect (726-728) because");
console.log("City is rendered INSIDE Scene -> React flushes child effects before parent effects.");
console.log("=> gameRef.buildings = [] wipes the freshly-populated city building list.");
