import { expect } from "vitest";
import { Binding, Given, Then } from "../../../src/index.js";

@Binding()
export class GlobReadingSteps {
  private read = false;

  @Given("the a step is read")
  a(): void {
    this.read = true;
  }

  @Given("the main step is read")
  main(): void {
    this.read = true;
  }

  @Then("the feature ran")
  ran(): void {
    expect(this.read).toBe(true);
  }
}
