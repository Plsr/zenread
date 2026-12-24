import { connection } from "next/server";

// Read per request: the Docker image is built without these variables.
export const getOperator = async () => {
  await connection();
  return {
    name: process.env.OPERATOR_NAME || null,
    email: process.env.CONTACT_EMAIL || null,
  };
};
