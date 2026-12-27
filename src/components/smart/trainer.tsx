"use client";
import { useEffect, useState } from "react";
import { Skeleton } from "@/components/ui/misc";
import type { SmartMethod, SmartSubject } from "@/lib/smart/methods";
import { MathTrainer } from "./math-trainer";
import { PhysicsProblems, PhysicsVisual } from "./physics-trainers";
import { ConceptMapTrainer, FeynmanTrainer, RecallTrainer } from "./explain-trainers";
import { ClassifyTrainer, ImmersionTrainer, LanguageSR, PracticeTest, SentenceBuilder, TranslateTrainer, VocabRecall, type Review } from "./language-trainers";

export type TrainerData = {
  reviews: Review[];
  due: string[];
  weak: string[];
  topic: string | null;
  maps: { id: string; title: string; nodes: { id: string; label: string; x: number; y: number }[]; edges: { from: string; to: string; label: string }[] }[];
};

/** Picks the interactive trainer for a method. */
export function Trainer(props: { subject: SmartSubject; method: SmartMethod; data: TrainerData }) {
  // Exercises are random: build them only in the browser so server and client HTML match.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  if (!ready) return <Skeleton className="h-80 w-full rounded-2xl" />;
  return <TrainerInner {...props} />;
}

function TrainerInner({ subject, method, data }: { subject: SmartSubject; method: SmartMethod; data: TrainerData }) {
  switch (method.trainer) {
    case "math-deliberate":
      return <MathTrainer mode="deliberate" startTopic={data.topic} weak={data.weak} due={data.due} />;
    case "math-worked":
      return <MathTrainer mode="worked" startTopic={data.topic} weak={data.weak} due={data.due} />;
    case "math-interleave":
      return <MathTrainer mode="interleave" startTopic={data.topic} weak={data.weak} due={data.due} />;
    case "physics-problems":
      return <PhysicsProblems due={data.due} />;
    case "physics-visual":
      return <PhysicsVisual />;
    case "feynman":
      return <FeynmanTrainer subject={subject as "physics" | "science" | "hebrew"} due={data.due} />;
    case "recall":
      return <RecallTrainer subject={subject} due={data.due} />;
    case "concept-map":
      return <ConceptMapTrainer saved={data.maps} />;
    case "vocab-recall":
      return <VocabRecall reviews={data.reviews} />;
    case "language-sr":
      return <LanguageSR lang={subject === "arabic" ? "arabic" : "english"} reviews={data.reviews} />;
    case "immersion":
      return <ImmersionTrainer />;
    case "translate":
      return <TranslateTrainer reviews={data.reviews} />;
    case "sentence":
      return <SentenceBuilder reviews={data.reviews} />;
    case "classify":
      return <ClassifyTrainer reviews={data.reviews} />;
    case "practice-test":
      return <PracticeTest />;
  }
}
