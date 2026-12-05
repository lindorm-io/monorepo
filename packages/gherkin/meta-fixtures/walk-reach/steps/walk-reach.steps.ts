import { expect } from "vitest";
import { Binding, Given, Then } from "../../../src/index.js";

@Binding()
export class WalkReachSteps {
  private read = false;

  @Given("the covered feature is read")
  covered(): void {
    this.read = true;
  }

  @Given("the dot-named draft is read")
  dotNamed(): void {
    this.read = true;
  }

  @Given("the dist draft is read")
  dist(): void {
    this.read = true;
  }

  @Given("the coverage draft is read")
  coverage(): void {
    this.read = true;
  }

  @Given("the linked draft is read")
  linked(): void {
    this.read = true;
  }

  @Given("the outside draft is read")
  outside(): void {
    this.read = true;
  }

  @Then("the feature ran")
  ran(): void {
    expect(this.read).toBe(true);
  }
}
