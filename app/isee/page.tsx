import { redirect } from "next/navigation";

/** ISEE Prep moved into Courses, which has a course for each ISEE level. */
export default function IseePrep() {
  redirect("/courses");
}
