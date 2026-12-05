import React from "react";
import { ReviewStudio } from "../../../../components/ReviewStudio";
import { RoleGate } from "../../../../components/RoleGate";

export default async function ProjectReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <RoleGate role="LEAD">
      <ReviewStudio projectId={id} />
    </RoleGate>
  );
}
