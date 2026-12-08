import { PropSet } from './PropSet.js';
import { CampProps } from './ch1/CampProps.js';
import { ForestProps } from './ch1/ForestProps.js';
import { RoadSurface } from './ch1/RoadSurface.js';
import { RoadsideProps } from './ch1/RoadsideProps.js';
import { Vehicles } from './ch1/Vehicles.js';

// Ch1Props: greybox stand-ins for chapter 1 (the foggy mountain road).
// Same contract as CommonProps.js: each builder gets { prop, size, factory } and returns an
// Object3D around the origin — metres, +Y up, front toward -Z, origin at bottom centre.
// Colours come from the palette. Use names that say "chapter 1" or are clearly its own
// (tree, guardrail, escape_car, ch1_*); a name may only be registered by one file.

export class Ch1Props extends PropSet {
  static id = 'ch1';

  static builders = {
    tree: ForestProps.tree,
    escape_car: Vehicles.escapeCar,
    guardrail: RoadsideProps.guardrail,
    guardrail_broken: RoadsideProps.guardrailBroken,
    ch1_lane_mark: RoadSurface.laneMark,
    ch1_barrier: RoadsideProps.barrier,
    ch1_barrier_fallen: RoadsideProps.barrierFallen,
    ch1_car_flipped: Vehicles.carFlipped,
    ch1_trash: RoadsideProps.trash,
    ch1_weeds: ForestProps.weeds,
    ch1_rock: ForestProps.rock,
    ch1_log: ForestProps.log,
    ch1_tire: Vehicles.tire,
    ch1_tent: CampProps.tent,
    ch1_campfire: CampProps.campfire,
    ch1_cabin: CampProps.cabin,
    ch1_bulb_string: CampProps.bulbString,
    ch1_turn_sign_right: RoadsideProps.turnSignRight,
    ch1_turn_sign_left: RoadsideProps.turnSignLeft,
    ch1_road: RoadSurface.road,
    ch1_ground: RoadSurface.ground,
    ch1_tree_fallen: ForestProps.treeFallen,
    ch1_tree_leaning: ForestProps.treeLeaning,
    ch1_lamp: (ctx) => RoadsideProps.lamp(ctx, 'dead'),
    ch1_lamp_stutter: (ctx) => RoadsideProps.lamp(ctx, 'stutter'),
    ch1_lamp_fallen: (ctx) => RoadsideProps.lamp(ctx, 'fallen'),
    ch1_car_crashed: Vehicles.carCrashed,
    ch1_car_open: Vehicles.carOpen,
    ch1_car_blocking: Vehicles.carBlocking,
    ch1_car_hazard: Vehicles.carHazard,
    ch1_car_lights: Vehicles.carLights,
    ch1_cone: RoadsideProps.cone,
    ch1_sign: RoadsideProps.sign,
    ch1_beacon: RoadsideProps.beacon,
    ch1_box_truck: (ctx) => Vehicles.boxTruck(ctx, 'blocking'),
    ch1_box_truck_looted: (ctx) => Vehicles.boxTruck(ctx, 'looted'),
  };

  static extras = {
    tree: ForestProps.treeModel,
    guardrail: (ctx) => RoadsideProps.fitRailModel(ctx, 12),
    guardrail_broken: (ctx) => RoadsideProps.fitRailModel(ctx, 9),
    // the jeep's caged tail lamps are 1.02 m up (LAMP_Z in art/blender/escape_car.py)
    escape_car: ({ factory, size, object }) => Vehicles.addTailGlow(factory, size, object, 1.02),
  };
}
