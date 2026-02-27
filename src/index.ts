import express from "express";
import dotenv from "dotenv";
import { PrismaClient, Contact } from "@prisma/client";

dotenv.config();

const prisma = new PrismaClient();
const app = express();
app.use(express.json());

// utility to normalize string or undefined
function normalize(val: any): string | undefined {
  if (val === null || val === undefined) return undefined;
  return String(val);
}

app.post("/identify", async (req, res) => {
  try {
    const email = normalize(req.body.email);
    const phoneNumber = normalize(req.body.phoneNumber);

    if (!email && !phoneNumber) {
      return res.status(400).json({ error: "email or phoneNumber required" });
    }

    // find contacts linking on either field
    const matches = await prisma.contact.findMany({
      where: {
        OR: [
          { email: email ?? undefined },
          { phoneNumber: phoneNumber ?? undefined },
        ],
      },
    });

    if (matches.length === 0) {
      // create new primary contact
      const created = await prisma.contact.create({
        data: {
          email,
          phoneNumber,
          linkPrecedence: "primary",
        },
      });
      return res.json({
        contact: {
          primaryContatctId: created.id,
          emails: email ? [email] : [],
          phoneNumbers: phoneNumber ? [phoneNumber] : [],
          secondaryContactIds: [],
        },
      });
    }

    // there are existing contacts - need to unify group
    // first gather all involved ids: matches + any secondaries pointing to them
    const matchIds = matches.map((c) => c.id);
    const secondaries = await prisma.contact.findMany({
      where: { linkedId: { in: matchIds } },
    });
    const allContacts = [...matches, ...secondaries];

    // determine ultimate primary: oldest createdAt among allContacts
    allContacts.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    const primary = allContacts[0];

    // if primary currently secondary, we may need to promote it? But spec treats oldest as primary
    // we will update others to link to primary
    const updates: Promise<any>[] = [];

    for (const c of allContacts) {
      if (c.id === primary.id) continue;
      if (c.linkPrecedence !== "secondary" || c.linkedId !== primary.id) {
        updates.push(
          prisma.contact.update({
            where: { id: c.id },
            data: { linkPrecedence: "secondary", linkedId: primary.id },
          })
        );
      }
    }

    // apply updates
    await Promise.all(updates);

    // check if the incoming info is already represented in group exactly
    const existsExact = allContacts.some((c) => {
      const emailMatch = email ? c.email === email : true;
      const phoneMatch = phoneNumber ? c.phoneNumber === phoneNumber : true;
      return emailMatch && phoneMatch;
    });

    let newContact: Contact | null = null;
    if (!existsExact) {
      // create new secondary with whatever data present
      newContact = await prisma.contact.create({
        data: {
          email,
          phoneNumber,
          linkPrecedence: "secondary",
          linkedId: primary.id,
        },
      });
      allContacts.push(newContact);
    }

    // rebuild final lists including the newly created if any
    const emailsSet = new Set<string>();
    const phonesSet = new Set<string>();
    const secondaryIds: number[] = [];

    for (const c of allContacts) {
      if (c.email) emailsSet.add(c.email);
      if (c.phoneNumber) phonesSet.add(c.phoneNumber);
      if (c.id !== primary.id) secondaryIds.push(c.id);
    }

    // ensure primary values come first in arrays
    const emailsArr = Array.from(emailsSet);
    const phonesArr = Array.from(phonesSet);

    // optionally rotate so that primary contact's email/phone are first
    if (primary.email) {
      const idx = emailsArr.indexOf(primary.email);
      if (idx > 0) {
        emailsArr.splice(idx, 1);
        emailsArr.unshift(primary.email);
      }
    }
    if (primary.phoneNumber) {
      const idx = phonesArr.indexOf(primary.phoneNumber);
      if (idx > 0) {
        phonesArr.splice(idx, 1);
        phonesArr.unshift(primary.phoneNumber);
      }
    }

    return res.json({
      contact: {
        primaryContatctId: primary.id,
        emails: emailsArr,
        phoneNumbers: phonesArr,
        secondaryContactIds: secondaryIds,
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "internal server error" });
  }
});

const port = process.env.PORT || 3000;
app.listen(port, () => {
  console.log(`Server listening on port ${port}`);
});
