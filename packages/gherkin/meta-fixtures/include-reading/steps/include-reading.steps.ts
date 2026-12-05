import { expect } from "vitest";
import { Binding, Given, Then } from "../../../src/index.js";

@Binding()
export class IncludeReadingSteps {
  private stepRan = false;

  @Given("the feature step runs")
  run(): void {
    this.stepRan = true;
  }

  @Then("the feature ran")
  ran(): void {
    expect(this.stepRan).toBe(true);
  }
}
