import { PropSet } from './PropSet.js';
import { OfficeFurniture } from './ch3/OfficeFurniture.js';
import { OfficeFixtures } from './ch3/OfficeFixtures.js';
import { Wreckage } from './ch3/Wreckage.js';
import { Stains } from './ch3/Stains.js';
import { Lighting } from './ch3/Lighting.js';
import { Camp } from './ch3/Camp.js';
import { Building } from './ch3/Building.js';
import { SetPieces } from './ch3/SetPieces.js';
import { Barrels } from './ch3/Barrels.js';
import { OfficeKit } from './ch3/OfficeKit.js';

// Ch3Props: greybox stand-ins for chapter 3 (the blacked-out office tower, server room and
// rooftop launch pad).
// Same contract as CommonProps.js: each builder gets { prop, size, factory } and returns an
// Object3D around the origin — metres, +Y up, front toward -Z, origin at bottom centre.
// Colours come from the palette (factory.material('key') reads greybox.<key>, defined in
// art/style/chapters/ch3.json). A name may only be registered by one file.
//
// Glow in this chapter: fuel barrels wear the accent colour, emergency lamps use the alarm
// colour, and the two warm lights (campfire, work lamp) plus the rack LEDs are the palette's
// greybox.ch3Fire / ch3Lamp / ch3Led.
//
// Chapter 3 files only; shared stand-ins belong in CommonProps.js.
//
// This file only registers the names. The builders live in props/ch3/, one class per group of
// props (Building, OfficeKit, OfficeFurniture, OfficeFixtures, Wreckage, Stains, Lighting, Camp, SetPieces, Barrels),
// with the helpers they share in ch3/Shared.js.

export class Ch3Props extends PropSet {
  static id = 'ch3';

  static builders = {
    fuel_barrel: Barrels.fuelBarrel,
    fuel_barrel_smoking: Barrels.fuelBarrelSmoking,
    fuel_barrel_wrecked: Barrels.fuelBarrelWrecked,
    server_rack: SetPieces.serverRack,
    freight_elevator: SetPieces.freightElevator,
    rocket: SetPieces.rocket,
    launch_pad: SetPieces.launchPad,
    cage: SetPieces.cage,

    office_kit_wall: OfficeKit.wall,
    office_kit_door: OfficeKit.door,
    office_kit_corner: OfficeKit.corner,
    office_kit_corridor: OfficeKit.corridor,
    office_kit_window: Building.window,
    office_kit_stairs: Building.stairs,
    ch3_ceiling: Building.ceiling,
    ch3_ceiling_lamp: Lighting.ceilingLamp,
    ch3_ceiling_lamp_on: Lighting.ceilingLampOn,
    ch3_ceiling_lamp_flicker: Lighting.ceilingLampFlicker,
    ch3_desk: OfficeFurniture.desk,
    ch3_chair: OfficeFurniture.chair,
    ch3_partition: OfficeFurniture.partition,
    ch3_cabinet: OfficeFurniture.cabinet,
    ch3_papers: Wreckage.papers,
    ch3_debris: Wreckage.debris,
    ch3_campfire: Camp.campfire,
    ch3_emergency_light: Lighting.emergencyLight,
    ch3_work_lamp: Lighting.workLamp,
    ch3_searchlight: Lighting.searchlight,
    ch3_vent: Building.vent,
    ch3_parapet: Building.parapet,
    ch3_stairs: Building.stairs,
    ch3_stair_hole: Building.stairHole,
    ch3_blood_pool: Stains.bloodPool,
    ch3_blood_trail: Stains.bloodTrail,
    ch3_blood_smear: Stains.bloodSmear,
    ch3_desk_flipped: OfficeFurniture.deskFlipped,
    ch3_partition_broken: OfficeFurniture.partitionBroken,
    ch3_ceiling_fallen: Wreckage.ceilingFallen,
    ch3_cables: Wreckage.cables,
    ch3_rubble: Wreckage.rubble,
    ch3_glass: Wreckage.glass,
    ch3_boards: Wreckage.boards,
    ch3_barricade: Wreckage.barricade,
    ch3_exit_sign: Lighting.exitSign,
    ch3_window: Building.window,
    ch3_tile_floor: Building.tileFloor,
    ch3_scorch: Stains.scorch,
    ch3_bullet_holes: Stains.bulletHoles,
    ch3_copier: OfficeFixtures.copier,
    ch3_vending: OfficeFixtures.vending,
    ch3_water_cooler: OfficeFixtures.waterCooler,
    ch3_sofa: OfficeFurniture.sofa,
    ch3_whiteboard: OfficeFixtures.whiteboard,
    ch3_logo_wall: OfficeFixtures.logoWall,
    ch3_clock: OfficeFixtures.clock,
    ch3_camp: Camp.camp,
    ch3_box_pile: Wreckage.boxPile,
    ch3_door_broken: Wreckage.doorBroken,
    ch3_extinguisher: OfficeFixtures.extinguisher,
    ch3_trash: Wreckage.trash,
    ch3_glass_wall: Building.glassWall,
    ch3_tape: Wreckage.tape,
  };
}
