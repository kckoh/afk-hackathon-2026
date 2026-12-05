import React from "react";
import { LeadProjectList } from "../../components/LeadProjectList";
import { RoleGate } from "../../components/RoleGate";

export default function ProjectsPage() {
  return (
    <RoleGate role="LEAD">
      <LeadProjectList />
    </RoleGate>
  );
}
