import { chooseMove, posKey } from "./engine.js";
onmessage = ({ data }) => postMessage(chooseMove({ ...data, seen: data.fens.map(posKey) }));
