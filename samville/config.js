// Personalisation for one order. This is the only file that changes per kid.
export default {
  kid: "Sam",                 // player's name: town is "<kid>ville", shops, signs, texts
  color: "#ff7eb6",           // favourite colour: player's outfit, car, paint blaster
  pet: { name: "Biscuit", type: "dog", color: "#f3c892" },   // type: "dog" or "cat"
  friends: ["Leo", "Mia", "Noah"],  // show up around town, wave and text you
  startVehicle: "car"         // "car", "moto", "bike" or "truck": parked next to you at the start
};
