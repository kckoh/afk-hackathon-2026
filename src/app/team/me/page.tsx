import React from "react";
import { MyTasks } from "../../../components/MyTasks";
import { RoleGate } from "../../../components/RoleGate";

export default function MyTasksPage() {
  return (
    <RoleGate role="MEMBER">
      <MyTasks />
    </RoleGate>
  );
}
