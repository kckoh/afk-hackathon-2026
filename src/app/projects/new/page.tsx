import React from "react";
import { NewProjectStudio } from "../../../components/NewProjectStudio";
import { RoleGate } from "../../../components/RoleGate";

export default function NewProjectPage() {
  return (
    <RoleGate role="LEAD">
      <NewProjectStudio />
    </RoleGate>
  );
}
