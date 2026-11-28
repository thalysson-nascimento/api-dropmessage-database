import { getAvatarThumbnailUrl } from "../../../../service/cloudinary.service";
import { verifyGoogleIdToken } from "../../../../lib/googleAuthVerification";
import createHttpError from "http-errors";
import { sign } from "jsonwebtoken";
import clientStripe from "../../../../config/stripe.config";
import { prismaCliente } from "../../../../database/prismaCliente";
import { getImageUrl } from "../../../../service/cloudinary.service";
import { GetLocationByIpService } from "../../../../service/GetLocationByIpService";
import { UserRedisInitializer } from "../../../../service/user-redis-inicialize";
import { CreateUserLocationUseCase } from "../../../user-location/create-user-location/useCase/createUserLocationUseCase";
import { CreateAccountWithGoogleRepository } from "./create-account-with-googleRepository";


export class CreateAccountWithGoogleUseCase {
  private repository: CreateAccountWithGoogleRepository;

  constructor() {
    this.repository = new CreateAccountWithGoogleRepository();
  }

  async execute(
    tokenGoogleOAuth: string,
    language: string,
    codeLanguage: string,
    countryLanguage: string,
    ip: string,
  ) {
    let stage = "start";
    try {

    const initializerRedis = new UserRedisInitializer();

    // =========================
    // VERIFY TOKEN
    // =========================

    stage = "verify_token";
    console.info("google-auth-stage", { stage });

    const ticket = await verifyGoogleIdToken(tokenGoogleOAuth);



    const payload = ticket.getPayload();



    if (!payload) {
      throw createHttpError(401, "Invalid token.");
    }

    const { sub, name, email, picture, exp } = payload;

    // =========================
    // VALIDATIONS
    // =========================

    const now = Math.floor(Date.now() / 1000);

    if (exp && exp < now) {
      throw createHttpError(401, "Expired token.");
    }

    if (!name) {
      throw createHttpError(400, "Name is required.");
    }

    if (!email) {
      throw createHttpError(400, "Email is required.");
    }

    if (!picture) {
      throw createHttpError(400, "Picture is required.");
    }

    // =========================
    // SEARCH USER
    // =========================

    stage = "user_lookup";
    console.info("google-auth-stage", { stage });

    let userClient = await prismaCliente.user.findFirst({
      where: {
        email: {
          equals: email,
          mode: "insensitive",
        },
      },

      select: {
        id: true,
        name: true,
        email: true,
        userHashPublic: true,
        isUploadAvatar: true,
        verificationTokenEmail: true,
        validatorLocation: true,
        ActivePlanGolFreeTrial: true,

        UserDescription: {
          select: {
            description: true,
          },
        },

        StripeSignature: {
          select: {
            status: true,
          },
        },

        SubscriptionPlanGoldFreeTrial: {
          select: {
            firstPublicationPostMessage: true,
            viewCardFreeTrial: true,
          },
        },

        avatar: {
          select: {
            image: true,
            thumbnail: true,
            thumbnailVersion: true,
            createdAt: true,

            user: {
              select: {
                name: true,
                email: true,
              },
            },
          },
        },
      },
    });



    // =========================
    // CREATE ACCOUNT IF NOT EXISTS
    // =========================

    if (!userClient) {
    stage = "create_account";
    console.info("google-auth-stage", { stage });

      await this.repository.createAccountWithGoogle(
        name,
        email,
        language,
        codeLanguage,
        countryLanguage,
      );

      userClient = await prismaCliente.user.findFirst({
        where: {
          email: {
            equals: email,
            mode: "insensitive",
          },
        },

        select: {
          id: true,
          name: true,
          email: true,
          userHashPublic: true,
          isUploadAvatar: true,
          verificationTokenEmail: true,
          validatorLocation: true,
          ActivePlanGolFreeTrial: true,

          UserDescription: {
            select: {
              description: true,
            },
          },

          StripeSignature: {
            select: {
              status: true,
            },
          },

          SubscriptionPlanGoldFreeTrial: {
            select: {
              firstPublicationPostMessage: true,
              viewCardFreeTrial: true,
            },
          },

          avatar: {
            select: {
              image: true,
            thumbnail: true,
            thumbnailVersion: true,
              createdAt: true,

              user: {
                select: {
                  name: true,
                  email: true,
                },
              },
            },
          },
        },
      });

      if (!userClient?.id) {
        throw createHttpError(404, "User not found.");
      }
    }

    // =========================
    // INITIALIZE REDIS
    // =========================

    stage = "redis_initialize";
    console.info("google-auth-stage", { stage });

    await initializerRedis.initialize(userClient.id);

    // =========================
    // CREATE OAUTH USER IF NOT EXISTS
    // =========================

    stage = "oauth_lookup";
    console.info("google-auth-stage", { stage });

    const oauthUser = await prismaCliente.oAuthUser.findFirst({
      where: {
        sub,
        providerId: "google",
      },
    });

    if (!oauthUser) {
    stage = "oauth_create";
    console.info("google-auth-stage", { stage });

      await this.repository.createOAuthUser(
        sub,
        "google",
        userClient.id,
        picture,
      );
    }

    // =========================
    // GENERATE JWT
    // =========================

    stage = "location";
    console.info("google-auth-stage", { stage });



    const getLocationByIpService = new GetLocationByIpService();

    const location = await getLocationByIpService.execute(ip);

    const createUserLocationUseCase = new CreateUserLocationUseCase();

    try {
      await createUserLocationUseCase.execute({
        ...location,
        userId: userClient.id,
      });
    } catch {
      // ignore
      console.error("Error creating user location");
    }

    stage = "token_create";
    const token = sign(
      {
        email,
      },
      process.env.JWT_SECRET as string,
      {
        subject: userClient.id,
        expiresIn: "7d",
      },
    );

    // =========================
    // STRIPE CUSTOMER
    // =========================

    stage = "stripe_lookup";
    console.info("google-auth-stage", { stage });

    let userStripeCustomer =
      await prismaCliente.userStripeCustomersId.findUnique({
        where: {
          userId: userClient.id,
        },
      });

    if (!userStripeCustomer) {
    stage = "stripe_create";
    console.info("google-auth-stage", { stage });

      const userStripeId = await this.createStripeUserCustomerID(name, email);

      userStripeCustomer = await prismaCliente.userStripeCustomersId.create({
        data: {
          userId: userClient.id,
          customerId: userStripeId.id,
        },
      });
    }

    // =========================
    // REGISTER LOGGED USER
    // =========================

    stage = "presence";
    console.info("google-auth-stage", { stage });

    await prismaCliente.loggedUsers.upsert({
      where: {
        userId: userClient.id,
      },

      update: {
        updatedAt: new Date(),
      },

      create: {
        userId: userClient.id,
      },
    });

    // =========================
    // SUCCESS
    // =========================



    return {
      token,
      expiresIn: "7d",

      statusSignature: !!userClient?.StripeSignature?.some(
        (s) => s.status === "active" || s.status === "trialing",
      ),

      userVerificationData: {
        userHashPublic: userClient.userHashPublic,
        isUploadAvatar: userClient.isUploadAvatar,
        verificationTokenEmail: userClient.verificationTokenEmail,
        bio: !!userClient?.UserDescription?.description,
      },

      avatar: {
        thumbnailUrl: getAvatarThumbnailUrl(userClient?.avatar),
        image: getImageUrl(userClient?.avatar?.image || ""),
        createdAt: userClient?.avatar?.createdAt,

        user: {
          name: userClient.name,
          email: userClient.email,
        },
      },
    };
    } catch (error: any) {
      if (error && typeof error === "object") error.authStage = stage;
      throw error;
    }
  }

  async createStripeUserCustomerID(name: string, email: string) {
    return await clientStripe.customers.create({
      email,
      name,
    });
  }
}
