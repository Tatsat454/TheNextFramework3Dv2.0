import { RegExpMatcher, englishDataset, englishRecommendedTransformers } from "obscenity";
import { cleanName } from "../src/world/raceway/sim.js";

// People and places the word list trips over.
const FINE=["dikshit","shital","shitara","cumming","penistone","slutsky","van dyke","rapeseed"];
const english=englishDataset.build();
const matcher=new RegExpMatcher({...english,...englishRecommendedTransformers,whitelistedTerms:[...english.whitelistedTerms,...FINE]});

// Checked as written and with the gaps closed, so "f u c k" is no way round it.
export function decent(name){
  const clean=cleanName(name), closed=clean.replace(/[ ._'-]+/g,"");
  const spaced=/^(?:[^ ._'-][ ._'-]+){2,}[^ ._'-]$/u.test(clean);
  return !matcher.hasMatch(clean) && !(spaced && matcher.hasMatch(closed));
}
