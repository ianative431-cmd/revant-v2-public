import { createContext } from "react";

export type ProductChoice = {
  id: string;
  thumbnail: string;
  index: number;
  quantity: number;
  size: string;
};

export const ProductChoiceContext = createContext<{
  choice: ProductChoice | null;
  setChoice: (next: ProductChoice | null) => void;
} | null>(null);
